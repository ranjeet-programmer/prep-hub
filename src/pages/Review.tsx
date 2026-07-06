/**
 * Every wrongly answered question lands here with its correct answer and
 * explanation — a ready-made revision list. "Got it" removes an entry once
 * you're confident.
 */
import { useState } from 'react';
import { dismissWrongAnswer, getWrongAnswers } from '../lib/store';
import { trackById } from '../lib/tracks';

export function Review() {
  const [entries, setEntries] = useState(getWrongAnswers());

  function dismiss(id: string) {
    dismissWrongAnswer(id);
    setEntries(getWrongAnswers());
  }

  if (entries.length === 0) {
    return (
      <div className="card p-10 text-center">
        <p className="text-3xl">🎉</p>
        <p className="mt-2 text-sm text-zinc-400">
          Nothing to review — wrong answers from quizzes will collect here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-400">
        {entries.length} question{entries.length === 1 ? '' : 's'} you missed. Re-read, then clear
        them once they stick.
      </p>
      {entries.map((entry) => (
        <div key={entry.id} className="card space-y-2.5 p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="badge bg-zinc-500/15 text-zinc-300 border-zinc-500/30">
              {trackById(entry.trackId).emoji} {trackById(entry.trackId).label}
            </span>
            <button onClick={() => dismiss(entry.id)} className="btn-ghost text-xs">
              ✓ Got it
            </button>
          </div>
          <p className="text-sm font-medium text-white">{entry.question}</p>
          <p className="text-sm text-emerald-300">✓ {entry.correctAnswer}</p>
          <p className="text-sm leading-relaxed text-zinc-400">{entry.explanation}</p>
        </div>
      ))}
    </div>
  );
}
