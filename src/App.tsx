import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { getLanguage, getStats, getStreak, setLanguage, type Language } from './lib/store';
import { TRACKS, trackById } from './lib/tracks';
import type { TrackId } from './lib/types';
import { News } from './pages/News';
import { Quiz } from './pages/Quiz';
import { Review } from './pages/Review';
import { Study } from './pages/Study';

// Viva pulls in three.js (~170 KB gzipped) — load it only when opened.
const Viva = lazy(() => import('./pages/Viva').then((m) => ({ default: m.Viva })));

type Mode = 'study' | 'quiz' | 'viva' | 'news' | 'review';

const MODES: Array<{ id: Mode; label: string }> = [
  { id: 'study', label: '🎲 Study' },
  { id: 'quiz', label: '📝 Quiz' },
  { id: 'viva', label: '🎙 Viva' },
  { id: 'news', label: '📰 Daily 5' },
  { id: 'review', label: '🔁 Review' },
];

export function App() {
  const [trackId, setTrackId] = useState<TrackId>('sebi');
  const [mode, setMode] = useState<Mode>('study');
  const [subject, setSubject] = useState<string | null>(null); // scope sentence for the LLM
  const [subjectLabel, setSubjectLabel] = useState<string | null>(null);
  const [quizTopic, setQuizTopic] = useState<string | null>(null);
  const [statsVersion, setStatsVersion] = useState(0);
  const [language, setLanguageState] = useState<Language>(getLanguage());

  function pickLanguage(next: Language) {
    setLanguage(next);
    setLanguageState(next);
  }

  const stats = useMemo(() => getStats(), [statsVersion]);
  const streak = useMemo(() => getStreak(), [statsVersion]);
  const track = trackById(trackId);
  const trackStats = stats[trackId];
  const accuracy =
    trackStats && trackStats.attempted > 0
      ? Math.round((trackStats.correct / trackStats.attempted) * 100)
      : null;

  const onStatsChanged = useCallback(() => setStatsVersion((v) => v + 1), []);

  const totalAttempted = Object.values(stats).reduce((sum, s) => sum + (s?.attempted ?? 0), 0);
  const totalCorrect = Object.values(stats).reduce((sum, s) => sum + (s?.correct ?? 0), 0);

  function pickTrack(id: TrackId) {
    setTrackId(id);
    setQuizTopic(null);
    setSubject(null);
    setSubjectLabel(null);
  }

  function pickSubject(label: string | null, scope: string | null) {
    setSubjectLabel(label);
    setSubject(scope);
    setQuizTopic(null);
  }

  return (
    <div className="mx-auto min-h-screen max-w-3xl px-4 py-8">
      <header className="mb-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-extrabold tracking-tight">
            <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
              PrepHub
            </span>
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex overflow-hidden rounded-full border border-zinc-800 bg-zinc-900/60 text-xs">
              {(
                [
                  ['english', 'EN'],
                  ['hindi', 'हिंदी'],
                  ['marathi', 'मराठी'],
                ] as Array<[Language, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => pickLanguage(id)}
                  title={`Explanations & Guru Cat speak ${id}`}
                  className={`px-3 py-1.5 font-medium transition-colors ${
                    language === id ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="stat-pill" title="Daily streak">
              🔥 <strong className="text-white">{streak}</strong> day{streak === 1 ? '' : 's'}
            </span>
            <span className="stat-pill" title="Overall accuracy">
              🎯{' '}
              <strong className="text-white">
                {totalAttempted > 0 ? `${Math.round((totalCorrect / totalAttempted) * 100)}%` : '—'}
              </strong>
              <span className="text-zinc-500">
                {' '}
                {totalCorrect}/{totalAttempted}
              </span>
            </span>
          </div>
        </div>
        <p className="mt-1.5 text-sm text-zinc-500">
          IT-Officer track for SEBI · NABARD · IBPS SO, plus AWS certs & senior-SWE interviews.
          Powered by Gemini — ₹0/month.
        </p>
      </header>

      {/* Track picker */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {TRACKS.map((t) => {
          const s = stats[t.id];
          const active = t.id === trackId;
          return (
            <button
              key={t.id}
              onClick={() => pickTrack(t.id)}
              title={t.blurb}
              className={`group rounded-2xl border px-2 py-3 text-center transition-all ${
                active
                  ? 'border-transparent bg-gradient-to-b from-indigo-500/25 to-violet-500/10 shadow-lg shadow-indigo-500/10 ring-1 ring-indigo-400/50'
                  : 'border-zinc-800 bg-zinc-900/50 hover:-translate-y-0.5 hover:border-zinc-700'
              }`}
            >
              <span className={`block text-xl transition-transform ${active ? 'scale-110' : 'group-hover:scale-110'}`}>
                {t.emoji}
              </span>
              <span className={`mt-1 block text-[11px] leading-tight ${active ? 'font-semibold text-white' : 'text-zinc-400'}`}>
                {t.label}
              </span>
              {s && s.attempted > 0 && (
                <span className="mt-0.5 block text-[10px] tabular-nums text-zinc-500">
                  {Math.round((s.correct / s.attempted) * 100)}% · {s.attempted}q
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Subject / phase chips */}
      <div className="scrollbar-none mb-4 flex gap-1.5 overflow-x-auto pb-1">
        <button
          onClick={() => pickSubject(null, null)}
          className={`chip ${subjectLabel === null ? 'chip-active' : ''}`}
        >
          Mixed
        </button>
        {track.subjects.map((s) => (
          <button
            key={s.label}
            onClick={() => pickSubject(s.label, s.scope)}
            className={`chip ${subjectLabel === s.label ? 'chip-active' : ''}`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Current track banner */}
      <div className="card mb-6 flex flex-wrap items-center gap-3 px-5 py-3.5">
        <span className="text-xl">{track.emoji}</span>
        <div className="flex-1">
          <p className="text-sm font-semibold text-white">
            {track.label}
            {subjectLabel && <span className="ml-2 text-indigo-300">→ {subjectLabel}</span>}
          </p>
          <p className="text-xs text-zinc-500">{track.blurb}</p>
        </div>
        {accuracy !== null && (
          <div className="text-right text-xs tabular-nums text-zinc-400">
            <p className="text-base font-semibold text-white">{accuracy}%</p>
            <p>
              {trackStats!.correct}/{trackStats!.attempted} correct
            </p>
          </div>
        )}
      </div>

      {/* Mode tabs */}
      <div className="mb-6 flex gap-1 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-1">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              mode === m.id
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'text-zinc-500 hover:bg-zinc-800/60 hover:text-zinc-300'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {mode === 'study' && (
        <Study
          trackId={trackId}
          subject={subject}
          language={language}
          onQuizTopic={(topic) => {
            setQuizTopic(topic);
            setMode('quiz');
          }}
        />
      )}
      {mode === 'quiz' && (
        <Quiz
          trackId={trackId}
          topic={quizTopic}
          subject={subject}
          onClearTopic={() => setQuizTopic(null)}
          onStatsChanged={onStatsChanged}
        />
      )}
      {mode === 'viva' && (
        <Suspense
          fallback={<p className="py-12 text-center text-sm text-zinc-500">Waking up Guru Cat… 🐱</p>}
        >
          <Viva trackId={trackId} subject={subject} language={language} onStatsChanged={onStatsChanged} />
        </Suspense>
      )}
      {mode === 'news' && <News trackId={trackId} />}
      {mode === 'review' && <Review />}

      <footer className="mt-12 border-t border-zinc-800/60 pt-4 text-center text-xs text-zinc-600">
        Questions are AI-generated in each exam's real pattern — for authentic past papers use the
        official SEBI/NABARD/IBPS archives and AWS official sample questions. Progress is stored in
        this browser only.
      </footer>
    </div>
  );
}
