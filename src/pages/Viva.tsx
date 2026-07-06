/**
 * Viva mode — Talking-Tom-style oral exam:
 *   Guru ji ASKS a question out loud (TTS) → you ANSWER by voice (speech
 *   recognition, or type as fallback) → Gemini GRADES the transcript →
 *   Guru ji speaks the feedback and shows the model answer → next question.
 * Scores feed the same per-track stats and streak as the quiz.
 */
import { useEffect, useRef, useState } from 'react';
import { Cat3D, type AvatarState } from '../components/Cat3D';
import { api } from '../lib/api';
import {
  getNeuralVoice,
  getSavage,
  recordAnswer,
  saveWrongAnswer,
  setNeuralVoice,
  setSavage,
  type Language,
} from '../lib/store';
import {
  isSpeaking,
  neuralVoiceBlockReason,
  speak,
  speechRecognitionSupported,
  startListening,
  stopSpeaking,
} from '../lib/speech';
import type { TrackId, VivaEval } from '../lib/types';

type Phase = 'welcome' | 'asking' | 'answering' | 'grading' | 'feedback';

interface Turn {
  question: string;
  answer: string;
  evaluation: VivaEval;
}

const SPEECH_LANG: Record<Language, string> = {
  english: 'en-IN',
  hindi: 'hi-IN',
  marathi: 'mr-IN',
};

export function Viva({
  trackId,
  subject,
  language,
  onStatsChanged,
}: {
  trackId: TrackId;
  subject: string | null;
  language: Language;
  onStatsChanged: () => void;
}) {
  const [phase, setPhase] = useState<Phase>('welcome');
  const [avatar, setAvatar] = useState<AvatarState>('idle');
  const [caption, setCaption] = useState(
    'Namaste! I am Guru ji. In viva mode I ask, YOU speak the answer — just like a real oral exam. Ready?',
  );
  const [question, setQuestion] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const [typed, setTyped] = useState('');
  const [evaluation, setEvaluation] = useState<VivaEval | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [error, setError] = useState<string | null>(null);
  const listenerRef = useRef<{ stop: () => void } | null>(null);
  const mouthRef = useRef(0); // fed by TTS (waveform amplitude or word beats) → lip sync
  const [savage, setSavageState] = useState(getSavage());
  const [neural, setNeuralState] = useState(getNeuralVoice());
  const voiceIn = speechRecognitionSupported();
  const speechLang = SPEECH_LANG[language];
  const voiceOpts = {
    lang: speechLang,
    language,
    neural,
    onMouth: (level: number) => {
      mouthRef.current = Math.max(mouthRef.current, level);
    },
  };

  // Stop any speech/mic when leaving the page or switching tracks.
  useEffect(
    () => () => {
      stopSpeaking();
      listenerRef.current?.stop();
    },
    [trackId],
  );

  async function askNext() {
    setError(null);
    setEvaluation(null);
    setTranscript('');
    setTyped('');
    setPhase('asking');
    setAvatar('thinking');
    setCaption('Hmm… let me pick a good one…');
    try {
      const { question: next } = await api.vivaAsk(
        trackId,
        subject ?? undefined,
        turns.map((turn) => turn.question),
        language,
      );
      setQuestion(next);
      setCaption(next);
      setAvatar('talking');
      speak(next, { ...voiceOpts, onEnd: () => setAvatar('idle') });
      setPhase('answering');
    } catch (err) {
      setError((err as Error).message);
      setPhase('welcome');
      setAvatar('idle');
    }
  }

  function beginListening() {
    stopSpeaking();
    setTranscript('');
    const listener = startListening({
      lang: speechLang,
      onUpdate: setTranscript,
      onDone: (finalText) => {
        listenerRef.current = null;
        setAvatar('idle');
        if (finalText.trim()) {
          void grade(finalText.trim());
        } else {
          setCaption('Kuch sunai nahi diya! Speak again, or type your answer below.');
          setError(null);
        }
      },
      onError: (message) => {
        listenerRef.current = null;
        setAvatar('idle');
        setError(message);
      },
    });
    if (listener) {
      listenerRef.current = listener;
      setAvatar('listening');
      setCaption('Listening… bolo!');
    }
  }

  async function grade(answer: string) {
    if (!question) return;
    setPhase('grading');
    setAvatar('thinking');
    setCaption('Checking your answer…');
    try {
      const result = await api.vivaEval(trackId, question, answer, language, savage);
      setEvaluation(result);
      setTurns((previous) => [...previous, { question, answer, evaluation: result }]);
      const pass = result.score >= 6;
      recordAnswer(trackId, pass);
      onStatsChanged();
      if (!pass) {
        saveWrongAnswer({
          trackId,
          question,
          correctAnswer: result.modelAnswer,
          explanation: result.feedback,
        });
      }
      setPhase('feedback');
      setAvatar(result.verdict === 'correct' ? 'happy' : result.verdict === 'wrong' ? 'scold' : 'talking');
      setCaption(result.feedback);
      speak(`${result.score} out of 10. ${result.feedback}`, {
        ...voiceOpts,
        onStart: () => setAvatar(result.verdict === 'wrong' ? 'scold' : 'talking'),
        onEnd: () => setAvatar(result.verdict === 'correct' ? 'happy' : 'idle'),
      });
    } catch (err) {
      setError((err as Error).message);
      setPhase('answering');
      setAvatar('idle');
    }
  }

  const sessionAvg =
    turns.length > 0
      ? (turns.reduce((sum, turn) => sum + turn.evaluation.score, 0) / turns.length).toFixed(1)
      : null;

  return (
    <div className="space-y-5">
      <div className="card fade-in p-6">
        <Cat3D
          state={avatar}
          mouthLevelRef={mouthRef}
          onPoke={() => {
            // Talking-Tom easter egg — but never interrupt a question/feedback.
            if (!isSpeaking()) {
              setAvatar('talking');
              speak('Meow! Padhai pe dhyaan do!', { ...voiceOpts, onEnd: () => setAvatar('idle') });
            }
          }}
        />
        <p className="mx-auto mt-4 max-w-lg text-center text-sm leading-relaxed text-zinc-200">
          {caption}
        </p>
        {sessionAvg && (
          <p className="mt-2 text-center text-xs tabular-nums text-zinc-500">
            Session: {turns.length} question{turns.length === 1 ? '' : 's'} · avg {sessionAvg}/10
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-zinc-500">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={savage}
              onChange={(event) => {
                setSavage(event.target.checked);
                setSavageState(event.target.checked);
              }}
              className="h-3.5 w-3.5 accent-red-500"
            />
            😈 Savage mode — below 7/10 he lets you have it (18+, your choice)
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={neural}
              onChange={(event) => {
                setNeuralVoice(event.target.checked);
                setNeuralState(event.target.checked);
              }}
              className="h-3.5 w-3.5 accent-indigo-500"
            />
            🎙 Human-like voice (small free quota; auto-falls back)
          </label>
        </div>
        {neural && neuralVoiceBlockReason() === 'quota' && (
          <p className="mt-1.5 text-center text-[11px] text-amber-400/80">
            Today's free neural-voice allowance is used up (resets daily, nothing to buy) —
            browser voice until then.
          </p>
        )}
        {neural && neuralVoiceBlockReason() === 'unavailable' && (
          <p className="mt-1.5 text-center text-[11px] text-amber-400/80">
            Neural voice couldn't be reached (check the API/key) — using the browser voice.
          </p>
        )}
      </div>

      {error && <p className="note-error">{error}</p>}

      {/* Controls per phase */}
      <div className="flex flex-wrap justify-center gap-2">
        {(phase === 'welcome' || phase === 'feedback') && (
          <button onClick={() => void askNext()} className="btn-primary">
            {phase === 'welcome' ? '🎙 Start viva' : 'Next question →'}
          </button>
        )}
        {phase === 'answering' && !listenerRef.current && voiceIn && (
          <button onClick={beginListening} className="btn-primary">
            🎤 Answer by voice
          </button>
        )}
        {phase === 'answering' && listenerRef.current && (
          <button onClick={() => listenerRef.current?.stop()} className="btn-primary !bg-red-600 hover:!bg-red-500">
            ■ Done answering
          </button>
        )}
        {phase === 'answering' && question && (
          <button
            onClick={() => {
              stopSpeaking();
              setAvatar('talking');
              speak(question, { ...voiceOpts, onEnd: () => setAvatar('idle') });
            }}
            className="btn-ghost"
          >
            ↻ Repeat question
          </button>
        )}
      </div>

      {/* Live transcript while speaking */}
      {phase === 'answering' && transcript && (
        <div className="card fade-in p-4">
          <p className="section-title !mb-1">You're saying</p>
          <p className="text-sm leading-relaxed text-indigo-200">{transcript}</p>
        </div>
      )}

      {/* Typed fallback */}
      {phase === 'answering' && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (typed.trim()) void grade(typed.trim());
          }}
          className="flex gap-2"
        >
          <input
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={voiceIn ? '…or type your answer' : 'Type your answer (voice needs Chrome/Edge)'}
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900/80 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-indigo-500"
          />
          <button type="submit" disabled={!typed.trim()} className="btn-secondary">
            Submit
          </button>
        </form>
      )}

      {/* Feedback detail */}
      {phase === 'feedback' && evaluation && (
        <div className="card fade-in space-y-3 p-5">
          <div className="flex items-center justify-between">
            <span
              className={`badge ${
                evaluation.verdict === 'correct'
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                  : evaluation.verdict === 'partial'
                    ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                    : 'border-red-500/30 bg-red-500/15 text-red-300'
              }`}
            >
              {evaluation.verdict}
            </span>
            <span className="text-lg font-semibold tabular-nums text-white">{evaluation.score}/10</span>
          </div>
          <div>
            <p className="section-title !mb-1">Model answer</p>
            <p className="text-sm leading-relaxed text-zinc-300">{evaluation.modelAnswer}</p>
          </div>
        </div>
      )}
    </div>
  );
}
