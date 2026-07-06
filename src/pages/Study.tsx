/**
 * Random-topic mode: roll a topic → read why it matters → unlock the full
 * theory + key points + memory hook → optionally jump into a quiz on it.
 */
import { useState } from 'react';
import { api } from '../lib/api';
import type { Language } from '../lib/store';
import type { Explanation, TopicCard, TrackId } from '../lib/types';

const WEIGHT_STYLE: Record<TopicCard['examWeight'], string> = {
  high: 'bg-red-500/15 text-red-300 border-red-500/30',
  medium: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  low: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30',
};

export function Study({
  trackId,
  subject,
  language,
  onQuizTopic,
}: {
  trackId: TrackId;
  subject: string | null;
  language: Language;
  onQuizTopic: (topic: string) => void;
}) {
  const [topic, setTopic] = useState<TopicCard | null>(null);
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [busy, setBusy] = useState<'topic' | 'explain' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function rollTopic() {
    setBusy('topic');
    setError(null);
    setExplanation(null);
    try {
      setTopic(await api.randomTopic(trackId, subject ?? undefined));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function unlock() {
    if (!topic) return;
    setBusy('explain');
    setError(null);
    try {
      setExplanation(await api.explain(trackId, topic.topic, language));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <button onClick={() => void rollTopic()} disabled={busy !== null} className="btn-primary">
        {busy === 'topic' ? 'Picking a topic…' : topic ? '🎲 Another topic' : '🎲 Give me a topic'}
      </button>

      {error && <p className="note-error">{error}</p>}

      {topic && (
        <div className="card fade-in space-y-3 p-6">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold text-white">{topic.topic}</h2>
            <span className={`badge ${WEIGHT_STYLE[topic.examWeight] ?? WEIGHT_STYLE.medium}`}>
              {topic.examWeight} weight
            </span>
          </div>
          <p className="text-sm leading-relaxed text-zinc-400">{topic.whyItMatters}</p>

          {!explanation && (
            <button onClick={() => void unlock()} disabled={busy !== null} className="btn-secondary">
              {busy === 'explain' ? 'Unlocking…' : '🔓 Unlock explanation'}
            </button>
          )}
        </div>
      )}

      {explanation && (
        <div className="card fade-in space-y-6 p-6">
          <section className="space-y-3">
            {explanation.theory.split(/\n\n+/).map((paragraph, i) => (
              <p key={i} className="text-sm leading-relaxed text-zinc-300">
                {paragraph}
              </p>
            ))}
          </section>

          <section>
            <h3 className="section-title">Key points to memorize</h3>
            <ul className="space-y-1.5">
              {explanation.keyPoints.map((point, i) => (
                <li key={i} className="flex gap-2 text-sm text-zinc-300">
                  <span className="text-indigo-400">•</span> {point}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="section-title">Worked example</h3>
            <p className="text-sm leading-relaxed text-zinc-300">{explanation.example}</p>
          </section>

          <section className="rounded-xl bg-indigo-500/10 px-4 py-3">
            <h3 className="section-title !mb-1">🧠 Memory hook</h3>
            <p className="text-sm text-indigo-200">{explanation.memoryHook}</p>
          </section>

          <button onClick={() => onQuizTopic(explanation.topic)} className="btn-primary">
            Quiz me on this topic →
          </button>
        </div>
      )}
    </div>
  );
}
