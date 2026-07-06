/**
 * All progress lives in localStorage — no accounts, no database, no cost.
 * Export/import lets you move it between machines.
 */
import type { NewsItem, QuizQuestion, TrackId, TrackStats, WrongAnswer } from './types';

const STATS_KEY = 'prephub.stats.v1';
const WRONG_KEY = 'prephub.wrong.v1';
const STREAK_KEY = 'prephub.streak.v1';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

const today = (): string => new Date().toISOString().slice(0, 10);

// --- Preferences -----------------------------------------------------------

export type Language = 'english' | 'hindi' | 'marathi';

export function getLanguage(): Language {
  const value = localStorage.getItem('prephub.language');
  return value === 'hindi' || value === 'marathi' ? value : 'english';
}

export function setLanguage(language: Language): void {
  localStorage.setItem('prephub.language', language);
}

export function getSavage(): boolean {
  return localStorage.getItem('prephub.savage') === 'true';
}

export function setSavage(enabled: boolean): void {
  localStorage.setItem('prephub.savage', String(enabled));
}

/** Neural (Gemini) TTS voice — default on; auto-falls back when quota runs out. */
export function getNeuralVoice(): boolean {
  return localStorage.getItem('prephub.neuralVoice') !== 'false';
}

export function setNeuralVoice(enabled: boolean): void {
  localStorage.setItem('prephub.neuralVoice', String(enabled));
}

// --- Stats ---------------------------------------------------------------

export type AllStats = Partial<Record<TrackId, TrackStats>>;

export function getStats(): AllStats {
  return read<AllStats>(STATS_KEY, {});
}

export function recordAnswer(trackId: TrackId, correct: boolean): void {
  const all = getStats();
  const current = all[trackId] ?? { attempted: 0, correct: 0 };
  all[trackId] = {
    attempted: current.attempted + 1,
    correct: current.correct + (correct ? 1 : 0),
  };
  write(STATS_KEY, all);
  bumpStreak();
}

// --- Daily streak ----------------------------------------------------------

interface Streak {
  days: number;
  lastDay: string;
}

export function getStreak(): number {
  const streak = read<Streak>(STREAK_KEY, { days: 0, lastDay: '' });
  if (!streak.lastDay) return 0;
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  // Streak is broken if the last activity is before yesterday.
  return streak.lastDay === today() || streak.lastDay === yesterday ? streak.days : 0;
}

function bumpStreak(): void {
  const streak = read<Streak>(STREAK_KEY, { days: 0, lastDay: '' });
  if (streak.lastDay === today()) return;
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  write(STREAK_KEY, {
    days: streak.lastDay === yesterday ? streak.days + 1 : 1,
    lastDay: today(),
  });
}

// --- Wrong-answer review list ------------------------------------------------

export function getWrongAnswers(): WrongAnswer[] {
  return read<WrongAnswer[]>(WRONG_KEY, []);
}

export function saveWrongAnswer(entry: Omit<WrongAnswer, 'id' | 'savedAt'>): void {
  const list = getWrongAnswers();
  list.unshift({ ...entry, id: crypto.randomUUID(), savedAt: new Date().toISOString() });
  write(WRONG_KEY, list.slice(0, 200));
}

export function dismissWrongAnswer(id: string): void {
  write(WRONG_KEY, getWrongAnswers().filter((entry) => entry.id !== id));
}

// --- Question bank -------------------------------------------------------------
// Every generated question is kept, keyed by its text, so a personal bank
// accumulates over time and can be re-practised offline (zero API calls).

const bankKey = (trackId: TrackId) => `prephub.bank.${trackId}.v1`;

export function addToBank(trackId: TrackId, questions: QuizQuestion[]): void {
  const bank = read<Record<string, QuizQuestion>>(bankKey(trackId), {});
  for (const question of questions) bank[question.question] = question;
  write(bankKey(trackId), bank);
}

export function bankCount(trackId: TrackId): number {
  return Object.keys(read<Record<string, QuizQuestion>>(bankKey(trackId), {})).length;
}

export function sampleBank(trackId: TrackId, count: number): QuizQuestion[] {
  const all = Object.values(read<Record<string, QuizQuestion>>(bankKey(trackId), {}));
  for (let i = all.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all.slice(0, count);
}

// --- News cache (one Gemini call per track per day) ---------------------------

export function getCachedNews(trackId: TrackId): NewsItem[] | null {
  return read<NewsItem[] | null>(`prephub.news.${trackId}.${today()}`, null);
}

export function cacheNews(trackId: TrackId, items: NewsItem[]): void {
  write(`prephub.news.${trackId}.${today()}`, items);
}
