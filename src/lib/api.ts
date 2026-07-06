import type { Explanation, NewsItem, QuizQuestion, TopicCard, TrackId, VivaEval } from './types';

async function call<T>(payload: Record<string, unknown>): Promise<T> {
  const response = await fetch('/api/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  // An empty body means the API sidecar itself is unreachable (dev proxy
  // returned a bare error) — surface that clearly instead of a JSON crash.
  const raw = await response.text();
  if (!raw) {
    throw new Error(
      'API server not reachable. Restart the app with `npm run dev` (it starts both the UI and the API).',
    );
  }
  let data: T & { error?: string };
  try {
    data = JSON.parse(raw) as T & { error?: string };
  } catch {
    throw new Error(`API returned an invalid response (${response.status}): ${raw.slice(0, 120)}`);
  }
  if (!response.ok || data.error) {
    throw new Error(data.error ?? `Request failed (${response.status})`);
  }
  return data;
}

export type ApiLanguage = 'english' | 'hindi' | 'marathi';

export const api = {
  randomTopic: (trackId: TrackId, subject?: string) =>
    call<TopicCard>({ task: 'topic', trackId, subject }),
  explain: (trackId: TrackId, topic: string, language: ApiLanguage = 'english') =>
    call<Explanation>({ task: 'explain', trackId, topic, language }),
  quiz: (trackId: TrackId, count = 5, topic?: string, subject?: string) =>
    call<{ questions: QuizQuestion[] }>({ task: 'quiz', trackId, count, topic, subject }),
  news: (trackId: TrackId) => call<{ items: NewsItem[] }>({ task: 'news', trackId }),
  vivaAsk: (
    trackId: TrackId,
    subject: string | undefined,
    previousQuestions: string[],
    language: ApiLanguage = 'english',
  ) => call<{ question: string }>({ task: 'viva-ask', trackId, subject, previousQuestions, language }),
  vivaEval: (
    trackId: TrackId,
    question: string,
    answer: string,
    language: ApiLanguage = 'english',
    savage = false,
  ) => call<VivaEval>({ task: 'viva-eval', trackId, question, answer, language, savage }),
};
