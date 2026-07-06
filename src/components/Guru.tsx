/**
 * Guru ji — the coach persona. Four moods, a speech bubble, and CSS-only
 * animation (pop on mood change, shake when scolding). Costs zero API calls;
 * the personalised scolding line comes with each quiz question.
 */

export type GuruMood = 'idle' | 'happy' | 'scold' | 'thinking';

const FACE: Record<GuruMood, string> = {
  idle: '🧙‍♂️',
  happy: '🤩',
  scold: '😤',
  thinking: '🤔',
};

const RING: Record<GuruMood, string> = {
  idle: 'from-indigo-500/40 to-violet-500/40',
  happy: 'from-emerald-500/50 to-teal-500/50',
  scold: 'from-red-500/50 to-orange-500/50',
  thinking: 'from-amber-500/40 to-yellow-500/40',
};

export const PRAISE_LINES = [
  'Wah! Ekdum sahi. Keep this speed in the exam. 🔥',
  "Correct! That's topper-level thinking.",
  'Shabash — crisp and correct. Next!',
  'Perfect. Now do it 500 more times. 😌',
];

export const SCOLD_LINES = [
  'Arre beta! Read the question TWICE before answering.',
  'Nahi nahi nahi. This was in your notes — revision skipped?',
  'Silly mistake! In the real exam this costs 0.25 negative.',
  'Focus! The distractor trapped you like a rookie.',
  'Pagal ho kya? Wahi galti dobara!',
  'Bewakoof jaisa answer mat do — dhyan se padho question!',
];

export function randomLine(lines: string[]): string {
  return lines[Math.floor(Math.random() * lines.length)]!;
}

export function Guru({ mood, line }: { mood: GuruMood; line: string }) {
  return (
    <div className="flex items-start gap-3">
      <div
        key={mood + line} // remount to replay the animation on each new reaction
        className={`guru-avatar bg-gradient-to-br ${RING[mood]} ${mood === 'scold' ? 'guru-shake' : 'guru-pop'}`}
      >
        <span className="text-2xl">{FACE[mood]}</span>
      </div>
      <div className="guru-bubble">
        <p className="text-sm leading-relaxed text-zinc-200">{line}</p>
      </div>
    </div>
  );
}
