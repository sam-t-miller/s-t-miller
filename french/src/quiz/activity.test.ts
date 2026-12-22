import { describe, expect, it } from 'vitest';
import { currentStreak, correctCount, goalProgress, reachedGoal, sourceCounts, type ActivityDay } from './activity';

function activityDay(date: string, flags: number, maori: number, dailyComplete = false): ActivityDay {
  return {
    date,
    correct: {
      'world-flags': { direct: flags, random: 0, daily: 0 },
      maori: { direct: 0, random: Math.min(maori, 3), daily: Math.max(0, maori - 3) },
    },
    dailyComplete,
  };
}

describe('quiz activity', () => {
  it('adds credits across sources and categories, with independent Daily completion', () => {
    const day = activityDay('2026-12-20', 6, 4);
    expect(sourceCounts(day, 'maori')).toEqual({ direct: 0, random: 3, daily: 1 });
    expect(correctCount(day, 'all')).toBe(10);
    expect(goalProgress(day, 'all')).toBe(6);
    expect(reachedGoal(day, 'all')).toBe(false);
    expect(reachedGoal(day, 'maori')).toBe(false);
    expect(reachedGoal(day, 'world-flags')).toBe(false);
    expect(reachedGoal(day, 'daily')).toBe(false);

    const completed = activityDay('2026-12-21', 0, 0, true);
    expect(reachedGoal(completed, 'daily')).toBe(true);
    expect(reachedGoal(completed, 'all')).toBe(false);
  });

  it('uses the highest individual quiz count for all-quiz goals and streaks', () => {
    const earned = activityDay('2026-12-20', 6, 10);
    const pending = activityDay('2026-12-21', 7, 9);
    const days = new Map([[earned.date, earned], [pending.date, pending]]);

    expect(correctCount(earned, 'all')).toBe(16);
    expect(goalProgress(earned, 'all')).toBe(10);
    expect(reachedGoal(earned, 'all')).toBe(true);
    expect(reachedGoal(pending, 'all')).toBe(false);
    expect(currentStreak(days, pending.date, 'all')).toEqual({ length: 1, earnedToday: false });
  });

  it('adds answer sources within each quiz before checking the all-quiz goal', () => {
    const day: ActivityDay = {
      date: '2026-12-22',
      correct: {
        'world-flags': { direct: 7, random: 0, daily: 0 },
        'country-finder': { direct: 1, random: 0, daily: 2 },
        presidents: { direct: 4, random: 0, daily: 1 },
        maori: { direct: 0, random: 0, daily: 1 },
      },
      dailyComplete: false,
    };

    expect(correctCount(day, 'all')).toBe(16);
    expect(goalProgress(day, 'all')).toBe(7);
    expect(reachedGoal(day, 'all')).toBe(false);
  });

  it('preserves a pending streak until midnight and extends it at the goal', () => {
    const days = new Map([
      ['2028-02-27', activityDay('2028-02-27', 0, 10)],
      ['2028-02-28', activityDay('2028-02-28', 0, 11)],
      ['2028-02-29', activityDay('2028-02-29', 0, 10)],
      ['2028-03-01', activityDay('2028-03-01', 0, 9)],
    ]);
    expect(currentStreak(days, '2028-03-01', 'maori')).toEqual({ length: 3, earnedToday: false });
    expect(currentStreak(days, '2028-03-02', 'maori')).toEqual({ length: 0, earnedToday: false });
    days.set('2028-03-01', activityDay('2028-03-01', 0, 10));
    expect(currentStreak(days, '2028-03-01', 'maori')).toEqual({ length: 4, earnedToday: true });
  });
});
