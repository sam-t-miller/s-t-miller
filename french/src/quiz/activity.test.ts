import { describe, expect, it } from 'vitest';
import { currentStreak, correctCount, reachedGoal, sourceCounts, type ActivityDay } from './activity';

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
    expect(reachedGoal(day, 'all')).toBe(true);
    expect(reachedGoal(day, 'maori')).toBe(false);
    expect(reachedGoal(day, 'world-flags')).toBe(false);
    expect(reachedGoal(day, 'daily')).toBe(false);

    const completed = activityDay('2026-12-21', 0, 0, true);
    expect(reachedGoal(completed, 'daily')).toBe(true);
    expect(reachedGoal(completed, 'all')).toBe(false);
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
