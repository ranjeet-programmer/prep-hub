/**
 * MCQ mode: 5 exam-pattern questions per round (fresh from Gemini, or replayed
 * offline from your accumulated bank). Guru ji reacts to every answer —
 * praise when right, a personalised scolding when wrong. Wrong answers land
 * in Review; every answer feeds the score and streak.
 */
import { useState } from 'react';
import { Guru, PRAISE_LINES, randomLine, SCOLD_LINES, type GuruMood } from '../components/Guru';
import { api } from '../lib/api';
import { addToBank, bankCount, recordAnswer, sampleBank, saveWrongAnswer } from '../lib/store';
import type { QuizQuestion, TrackId } from '../lib/types';

const DIFFICULTY_STYLE: Record<string, string> = {
  easy: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  medium: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  hard: 'bg-red-500/15 text-red-300 border-red-500/30',
};

export function Quiz({
  trackId,
  topic,
  subject,
  onClearTopic,
  onStatsChanged,
}: {
  trackId: TrackId;
  topic: string | null;
  subject: string | null;
  onClearTopic: () => void;
  onStatsChanged: () => void;
}) {
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [current, setCurrent] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [roundScore, setRoundScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guru, setGuru] = useState<{ mood: GuruMood; line: string }>({
    mood: 'idle',
    line: 'Ready? 5 questions, exam pattern, no guessing shortcuts. Chalo shuru karein!',
  });

  const savedCount = bankCount(trackId);

  function beginRound(fresh: QuizQuestion[]) {
    setQuestions(fresh);
    setCurrent(0);
    setPicked(null);
    setRoundScore(0);
    setFinished(false);
    setGuru({ mood: 'idle', line: 'Question 1. Take your time — accuracy first, speed later.' });
  }

  async function startRound() {
    setBusy(true);
    setError(null);
    setGuru({ mood: 'thinking', line: 'Setting your paper… fresh questions coming up.' });
    try {
      const { questions: fresh } = await api.quiz(trackId, 5, topic ?? undefined, subject ?? undefined);
      if (!fresh?.length) throw new Error('No questions generated — try again');
      addToBank(trackId, fresh);
      beginRound(fresh);
    } catch (err) {
      setError((err as Error).message);
      setGuru({ mood: 'scold', line: 'Network/quota hiccup. Not your fault — try again.' });
    } finally {
      setBusy(false);
    }
  }

  function startBankRound() {
    const sample = sampleBank(trackId, 5);
    if (sample.length === 0) return;
    beginRound(sample);
    setGuru({ mood: 'idle', line: 'Replay round from your own bank — no excuses, you have seen these before!' });
  }

  function choose(index: number) {
    if (picked !== null) return;
    const question = questions[current]!;
    const correct = index === question.correctIndex;
    setPicked(index);
    if (correct) setRoundScore((score) => score + 1);
    recordAnswer(trackId, correct);
    setGuru(
      correct
        ? { mood: 'happy', line: randomLine(PRAISE_LINES) }
        : { mood: 'scold', line: question.coachComment || randomLine(SCOLD_LINES) },
    );
    if (!correct) {
      saveWrongAnswer({
        trackId,
        question: question.question,
        correctAnswer: question.options[question.correctIndex]!,
        explanation: question.explanation,
      });
    }
    onStatsChanged();
  }

  function next() {
    if (current + 1 >= questions.length) {
      setFinished(true);
      setGuru(
        roundScore >= 4
          ? { mood: 'happy', line: 'Now THIS is exam form. Same energy tomorrow!' }
          : roundScore >= 3
            ? { mood: 'idle', line: 'Decent. But "decent" does not clear cut-offs — review the misses.' }
            : { mood: 'scold', line: 'Beta, Review tab. Now. We revise until these stick.' },
      );
    } else {
      setCurrent((i) => i + 1);
      setPicked(null);
      setGuru({ mood: 'idle', line: `Question ${current + 2}. Fresh mind, read carefully.` });
    }
  }

  const question = questions[current];

  return (
    <div className="space-y-5">
      <Guru mood={guru.mood} line={guru.line} />

      {topic && (
        <div className="flex items-center gap-2 text-sm text-zinc-400">
          Quizzing on: <span className="font-medium text-indigo-300">{topic}</span>
          <button onClick={onClearTopic} className="text-zinc-500 underline hover:text-zinc-300">
            switch to mixed
          </button>
        </div>
      )}

      {questions.length === 0 && (
        <div className="flex flex-wrap gap-2">
          <button onClick={() => void startRound()} disabled={busy} className="btn-primary">
            {busy ? 'Writing questions…' : '📝 New 5-question round'}
          </button>
          {savedCount >= 5 && (
            <button onClick={startBankRound} disabled={busy} className="btn-secondary">
              ♻️ Replay from my bank ({savedCount} saved · offline)
            </button>
          )}
        </div>
      )}
      {error && <p className="note-error">{error}</p>}

      {question && !finished && (
        <div className="card fade-in space-y-4 p-6">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>
              Question {current + 1} / {questions.length}
            </span>
            <span className={`badge ${DIFFICULTY_STYLE[question.difficulty] ?? ''}`}>
              {question.difficulty}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-white">{question.question}</p>

          <div className="space-y-2">
            {question.options.map((option, i) => {
              const isCorrect = picked !== null && i === question.correctIndex;
              const isWrongPick = picked === i && i !== question.correctIndex;
              return (
                <button
                  key={i}
                  onClick={() => choose(i)}
                  disabled={picked !== null}
                  className={`block w-full rounded-xl border px-4 py-3 text-left text-sm transition-all ${
                    isCorrect
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-100'
                      : isWrongPick
                        ? 'border-red-500 bg-red-500/15 text-red-200'
                        : picked !== null
                          ? 'border-zinc-800 text-zinc-500'
                          : 'border-zinc-800 bg-zinc-900/60 text-zinc-200 hover:-translate-y-0.5 hover:border-indigo-500/60 hover:bg-zinc-800'
                  }`}
                >
                  <span className="mr-2 font-semibold">{String.fromCharCode(65 + i)}.</span>
                  {option}
                </button>
              );
            })}
          </div>

          {picked !== null && (
            <div
              className={`fade-in rounded-xl px-4 py-3 text-sm ${
                picked === question.correctIndex
                  ? 'bg-emerald-500/10 text-emerald-200'
                  : 'bg-red-500/10 text-red-200'
              }`}
            >
              <p className="mb-1 font-semibold">
                {picked === question.correctIndex
                  ? '✓ Correct'
                  : `✗ Wrong — correct answer: ${String.fromCharCode(65 + question.correctIndex)}. ${question.options[question.correctIndex]}`}
              </p>
              <p className="leading-relaxed text-zinc-300">{question.explanation}</p>
            </div>
          )}

          {picked !== null && (
            <button onClick={next} className="btn-secondary">
              {current + 1 >= questions.length ? 'Finish round' : 'Next question →'}
            </button>
          )}
        </div>
      )}

      {finished && (
        <div className="card fade-in space-y-4 p-8 text-center">
          <p className="text-4xl">{roundScore >= 4 ? '🏆' : roundScore >= 3 ? '👏' : '📚'}</p>
          <p className="text-xl font-semibold text-white">
            {roundScore} / {questions.length}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button onClick={() => void startRound()} disabled={busy} className="btn-primary">
              {busy ? 'Writing questions…' : 'Another fresh round'}
            </button>
            {bankCount(trackId) >= 5 && (
              <button onClick={startBankRound} className="btn-secondary">
                ♻️ Replay from bank
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
