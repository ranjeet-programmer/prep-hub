/**
 * Speech I/O for Guru Cat.
 *
 * Voice OUT, two tiers:
 *   1. Neural: Gemini TTS via our /api proxy — human-like, speaks
 *      English/Hindi/Marathi natively. Free quota is small (~15/day), so any
 *      failure disables it for an hour and tier 2 takes over seamlessly.
 *   2. Browser speechSynthesis — voice picker prefers Google/'Natural'
 *      network voices (far less robotic than the local defaults).
 *   Both report mouth levels: neural from the real audio waveform (true lip
 *   sync), browser from word-boundary events.
 *
 * Voice IN: webkitSpeechRecognition. The final chunk of a dictation arrives
 * ASYNCHRONOUSLY after stop(), so results are only delivered from onend —
 * with an interim-text fallback — otherwise answers get lost.
 */

export type SpokenLanguage = 'english' | 'hindi' | 'marathi';

export interface SpeakHandlers {
  onStart?: () => void;
  onEnd?: () => void;
  /** 0..1 mouth-openness signal for the avatar's lip sync. */
  onMouth?: (level: number) => void;
  /** BCP-47 tag for the browser voice, e.g. 'hi-IN'. */
  lang?: string;
  /** Language hint for neural TTS text. */
  language?: SpokenLanguage;
  /** Try the neural voice first (falls back automatically). */
  neural?: boolean;
}

// --- Neural tier ------------------------------------------------------------

let neuralBlockedUntil = 0;
let neuralBlockReason: 'quota' | 'unavailable' | null = null;
let currentPlayback: { stop: () => void } | null = null;

/** False while the neural tier is parked (auto-retries after an hour). */
export function neuralVoiceUsable(): boolean {
  return Date.now() > neuralBlockedUntil;
}

/** Why the neural tier is parked: 'quota' (free daily limit) or 'unavailable'. */
export function neuralVoiceBlockReason(): 'quota' | 'unavailable' | null {
  return neuralVoiceUsable() ? null : neuralBlockReason;
}

function playPcm(base64: string, mimeType: string, handlers?: SpeakHandlers): { stop: () => void } {
  const sampleRate = Number(/rate=(\d+)/.exec(mimeType)?.[1] ?? 24000);
  const raw = atob(base64);
  const sampleCount = raw.length >> 1;
  const context = new AudioContext();
  const buffer = context.createBuffer(1, sampleCount, sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i += 1) {
    let value = raw.charCodeAt(2 * i) | (raw.charCodeAt(2 * i + 1) << 8);
    if (value >= 0x8000) value -= 0x10000;
    channel[i] = value / 32768;
  }

  const source = context.createBufferSource();
  source.buffer = buffer;
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  analyser.connect(context.destination);

  const samples = new Uint8Array(analyser.frequencyBinCount);
  let frame = 0;
  const tick = () => {
    analyser.getByteTimeDomainData(samples);
    let sum = 0;
    for (const sample of samples) {
      const centered = (sample - 128) / 128;
      sum += centered * centered;
    }
    handlers?.onMouth?.(Math.min(1, Math.sqrt(sum / samples.length) * 5));
    frame = requestAnimationFrame(tick);
  };

  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(frame);
    void context.close().catch(() => undefined);
    handlers?.onEnd?.();
  };
  source.onended = finish;
  handlers?.onStart?.();
  source.start();
  frame = requestAnimationFrame(tick);

  return {
    stop: () => {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
      finish();
    },
  };
}

async function speakNeural(text: string, handlers?: SpeakHandlers): Promise<void> {
  const response = await fetch('/api/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task: 'tts', text, language: handlers?.language ?? 'english' }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    audio?: string;
    mimeType?: string;
    error?: string;
  };
  if (!response.ok || !data.audio) {
    // Park the neural tier for an hour, remembering why: 429/quota text means
    // the free daily limit; anything else (API down, bad key) is transient.
    neuralBlockedUntil = Date.now() + 60 * 60 * 1000;
    neuralBlockReason =
      response.status === 429 || /quota|exhausted|rate/i.test(data.error ?? '')
        ? 'quota'
        : 'unavailable';
    throw new Error(data.error ?? `TTS failed (${response.status})`);
  }
  currentPlayback = playPcm(data.audio, data.mimeType ?? 'audio/L16;rate=24000', handlers);
}

// --- Browser tier -------------------------------------------------------------

const voiceCache = new Map<string, SpeechSynthesisVoice | null>();

/**
 * Least-robotic available voice: Google/Microsoft-Natural network voices
 * first, then any exact-language voice, Hindi as Marathi fallback, then
 * Indian English, then anything.
 */
function pickVoice(lang: string): SpeechSynthesisVoice | null {
  if (voiceCache.has(lang)) return voiceCache.get(lang)!;
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const prefix = lang.split('-')[0]!;
  const matches = (v: SpeechSynthesisVoice, p: string) => v.lang.replace('_', '-').startsWith(p);
  const premium = (v: SpeechSynthesisVoice) =>
    /google|natural|neural|online/i.test(v.name) || !v.localService;
  const voice =
    voices.find((v) => matches(v, prefix) && premium(v)) ??
    voices.find((v) => matches(v, prefix)) ??
    (prefix === 'mr'
      ? (voices.find((v) => matches(v, 'hi') && premium(v)) ?? voices.find((v) => matches(v, 'hi')))
      : undefined) ??
    voices.find((v) => v.lang.replace('_', '-') === 'en-IN') ??
    voices.find((v) => matches(v, 'en') && premium(v)) ??
    voices.find((v) => matches(v, 'en')) ??
    null;
  voiceCache.set(lang, voice);
  return voice;
}

if (typeof window !== 'undefined' && window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = () => voiceCache.clear();
}

function speakBrowser(text: string, handlers?: SpeakHandlers): void {
  if (!window.speechSynthesis) {
    handlers?.onEnd?.();
    return;
  }
  const utterance = new SpeechSynthesisUtterance(text);
  const lang = handlers?.lang ?? 'en-IN';
  utterance.lang = lang;
  const voice = pickVoice(lang);
  if (voice) utterance.voice = voice;
  utterance.rate = 1.02;
  utterance.pitch = 1.04;
  utterance.onstart = () => handlers?.onStart?.();
  utterance.onend = () => handlers?.onEnd?.();
  utterance.onerror = () => handlers?.onEnd?.();
  utterance.onboundary = () => handlers?.onMouth?.(1);
  window.speechSynthesis.speak(utterance);
}

// --- Public API -----------------------------------------------------------------

export function speak(text: string, handlers?: SpeakHandlers): void {
  stopSpeaking();
  if (handlers?.neural && neuralVoiceUsable()) {
    speakNeural(text, handlers).catch(() => speakBrowser(text, handlers));
    return;
  }
  speakBrowser(text, handlers);
}

export function stopSpeaking(): void {
  window.speechSynthesis?.cancel();
  currentPlayback?.stop();
  currentPlayback = null;
}

export function isSpeaking(): boolean {
  return (window.speechSynthesis?.speaking ?? false) || currentPlayback !== null;
}

// --- Speech recognition -----------------------------------------------------------

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
      }) => void)
    | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
}

export function speechRecognitionSupported(): boolean {
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition);
}

export function startListening(handlers: {
  onUpdate: (transcript: string) => void;
  onDone: (transcript: string) => void;
  onError: (message: string) => void;
  /** BCP-47 tag for recognition, e.g. 'hi-IN'. Defaults to en-IN. */
  lang?: string;
}): { stop: () => void } | null {
  const w = window as unknown as Record<string, new () => RecognitionLike>;
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) return null;

  const recognition = new Ctor();
  recognition.lang = handlers.lang ?? 'en-IN';
  recognition.continuous = true;
  recognition.interimResults = true;

  let finalText = '';
  let latest = ''; // includes interim words — the fallback if stop() beats finalization
  let doneFired = false;
  let failed = false;
  let forceTimer: ReturnType<typeof setTimeout> | undefined;

  const fireDone = () => {
    if (doneFired || failed) return;
    doneFired = true;
    if (forceTimer) clearTimeout(forceTimer);
    handlers.onDone((finalText.trim() || latest).trim());
  };

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i]!;
      if (result.isFinal) finalText += `${result[0]!.transcript} `;
      else interim += result[0]!.transcript;
    }
    latest = (finalText + interim).trim();
    handlers.onUpdate(latest);
  };
  // Final results flush right before onend — deliver the answer only here.
  recognition.onend = fireDone;
  recognition.onerror = (event) => {
    if (event.error === 'no-speech' || event.error === 'aborted') return;
    failed = true;
    handlers.onError(
      event.error === 'not-allowed'
        ? 'Microphone permission was denied — allow it or type your answer instead.'
        : `Speech recognition error: ${event.error}`,
    );
  };
  recognition.start();

  return {
    stop: () => {
      recognition.stop();
      // Safety net: if onend never arrives, deliver what we have.
      forceTimer = setTimeout(fireDone, 1500);
    },
  };
}
