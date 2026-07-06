/**
 * Daily reading: 5 fresh AI news/blog items via Gemini + Google Search
 * grounding. Cached in localStorage per track per day so the free-tier
 * quota isn't burned on refreshes.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { cacheNews, getCachedNews } from '../lib/store';
import type { NewsItem, TrackId } from '../lib/types';

export function News({ trackId }: { trackId: TrackId }) {
  const [items, setItems] = useState<NewsItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (force: boolean) => {
      if (!force) {
        const cached = getCachedNews(trackId);
        if (cached) {
          setItems(cached);
          return;
        }
      }
      setBusy(true);
      setError(null);
      try {
        const { items: fresh } = await api.news(trackId);
        setItems(fresh);
        cacheNews(trackId, fresh);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [trackId],
  );

  useEffect(() => {
    setItems(null);
    void load(false);
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-zinc-400">
          Today's 5 — AI news + reads picked for your track. Refreshes once a day.
        </p>
        <button onClick={() => void load(true)} disabled={busy} className="btn-ghost">
          {busy ? 'Fetching…' : '↻ Refresh'}
        </button>
      </div>

      {error && <p className="note-error">{error}</p>}
      {busy && !items && <p className="py-10 text-center text-sm text-zinc-500">Searching the news…</p>}

      {items?.map((item, i) => (
        <a
          key={i}
          href={item.url}
          target="_blank"
          rel="noreferrer noopener"
          className="card block p-5 transition-colors hover:border-zinc-600"
        >
          <div className="mb-1.5 flex items-baseline justify-between gap-4">
            <h3 className="font-medium text-white">{item.title}</h3>
            <span className="shrink-0 text-xs text-indigo-300">{item.source}</span>
          </div>
          <p className="text-sm leading-relaxed text-zinc-400">{item.summary}</p>
        </a>
      ))}
    </div>
  );
}
