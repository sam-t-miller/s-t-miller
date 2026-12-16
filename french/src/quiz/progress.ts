export const progressKey = 'quiz.attempts.v1';
export const attemptLimit = 5;
export type Attempts = Readonly<Record<string, readonly boolean[]>>;

export function questionWeight(attempts: Attempts, id: string): number {
  const recent = attempts[id] ?? [];
  const misses = recent.filter(correct => !correct).length;
  return recent.length === attemptLimit && misses === 0 ? 0 : 1 + misses;
}
