import { quizIds, type QuizId } from './activity-quizzes';
export { quizIds, type QuizId };

export type ActivityFilter = QuizId | 'all' | 'daily';
export type AnswerSource = 'direct' | 'random' | 'daily';
export type AnswerCounts = Record<AnswerSource, number>;

export interface ActivityDay {
  date: string;
  correct: Partial<Record<QuizId, AnswerCounts>>;
  dailyComplete: boolean;
}

export const dailyGoal = 10;
export const emptyCounts: Readonly<AnswerCounts> = { direct: 0, random: 0, daily: 0 };

export function localDate(date = new Date()): string {
  return [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export function localNoon(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

export function sourceCounts(day: ActivityDay | undefined, filter: ActivityFilter): Readonly<AnswerCounts> {
  if (filter === 'daily') return emptyCounts;
  if (filter !== 'all') return day?.correct[filter] ?? emptyCounts;
  const result = { ...emptyCounts };
  for (const counts of Object.values(day?.correct ?? {})) {
    result.direct += counts.direct;
    result.random += counts.random;
    result.daily += counts.daily;
  }
  return result;
}

export function correctCount(day: ActivityDay | undefined, filter: ActivityFilter) {
  const { direct, random, daily } = sourceCounts(day, filter);
  return direct + random + daily;
}

export function goalProgress(day: ActivityDay | undefined, filter: Exclude<ActivityFilter, 'daily'>) {
  if (filter !== 'all') return correctCount(day, filter);
  return quizIds.reduce((best, quiz) => Math.max(best, correctCount(day, quiz)), 0);
}

export function reachedGoal(day: ActivityDay | undefined, filter: ActivityFilter): boolean {
  return filter === 'daily' ? Boolean(day?.dailyComplete) : goalProgress(day, filter) >= dailyGoal;
}

export function currentStreak(days: ReadonlyMap<string, ActivityDay>, today: string, filter: ActivityFilter) {
  const date = localNoon(today);
  const earnedToday = reachedGoal(days.get(today), filter);
  if (!earnedToday) date.setDate(date.getDate() - 1);
  let length = 0;
  while (reachedGoal(days.get(localDate(date)), filter)) {
    length++;
    date.setDate(date.getDate() - 1);
  }
  return { length, earnedToday };
}
