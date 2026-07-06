export type TrackId = 'sebi' | 'nabard' | 'ibps' | 'it' | 'aws-saa' | 'aws-dva' | 'aws-sap';

export interface TopicCard {
  topic: string;
  whyItMatters: string;
  examWeight: 'high' | 'medium' | 'low';
}

export interface Explanation {
  topic: string;
  theory: string;
  keyPoints: string[];
  example: string;
  memoryHook: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  /** One-liner from the coach persona, shown when you get it wrong. */
  coachComment?: string;
}

export interface VivaEval {
  score: number;
  verdict: 'correct' | 'partial' | 'wrong';
  feedback: string;
  modelAnswer: string;
}

export interface Subject {
  label: string;
  /** Scope sentence sent to the LLM to restrict topic/question generation. */
  scope: string;
}

export interface NewsItem {
  title: string;
  summary: string;
  source: string;
  url: string;
}

export interface TrackStats {
  attempted: number;
  correct: number;
  /** Consecutive days with at least one attempted question (any track). */
  lastActiveDay?: string;
}

export interface WrongAnswer {
  id: string;
  trackId: TrackId;
  question: string;
  correctAnswer: string;
  explanation: string;
  savedAt: string;
}
