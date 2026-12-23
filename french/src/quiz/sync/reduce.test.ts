import { describe, expect, it } from 'vitest';
import { currentStreak, goalProgress } from '../activity';
import { questionWeight } from '../progress';
import { reduceQuizProgress } from './reduce';
import type { QuizProgressChange } from './changes';

const at = Date.parse('2026-12-23T00:00:00Z');

type ChangeInput = QuizProgressChange extends infer Change
  ? Change extends QuizProgressChange ? Omit<Change, 'at'> & { at?: number } : never
  : never;

function change(value: ChangeInput): QuizProgressChange {
  const { at: changeTime, ...fields } = value;
  return { ...fields, at: changeTime ?? at } as QuizProgressChange;
}

describe('quiz progress reduction', () => {
  it('is stable across replay order and duplicate delivery', () => {
    const changes = [
      change({ kind: 'seedCount', id: 'seed-small', date: '2026-12-23', quiz: 'world-flags', source: 'direct', count: 6 }),
      change({ kind: 'seedCount', id: 'seed-large', date: '2026-12-23', quiz: 'world-flags', source: 'direct', count: 8 }),
      change({ kind: 'credit', id: 'credit-1', date: '2026-12-23', quiz: 'world-flags', source: 'direct' }),
      change({ kind: 'credit', id: 'credit-2', date: '2026-12-23', quiz: 'world-flags', source: 'direct' }),
      change({ kind: 'flag', id: 'flag-on', questionId: 'q1', enabled: true }),
      change({ kind: 'flag', id: 'flag-off', questionId: 'q1', enabled: false, at: at + 1 }),
      change({ kind: 'pass', id: 'pass', scope: '1.1', direction: 'en-mi' }),
    ];
    const forward = reduceQuizProgress(changes);
    const reverse = reduceQuizProgress([...changes].reverse().concat(changes[0]!));

    expect([...forward.activityDays]).toEqual([...reverse.activityDays]);
    expect([...forward.flags]).toEqual([]);
    expect(forward.maoriPasses).toEqual(reverse.maoriPasses);
    expect(forward.activityDays.get('2026-12-23')?.correct['world-flags']?.direct).toBe(10);
  });

  it('calculates all-quiz progress as the strongest individual quiz count', () => {
    const state = reduceQuizProgress([
      change({ kind: 'seedCount', id: 'flags', date: '2026-12-22', quiz: 'world-flags', source: 'direct', count: 6 }),
      change({ kind: 'seedCount', id: 'maori', date: '2026-12-22', quiz: 'maori', source: 'direct', count: 4 }),
    ]);
    const day = state.activityDays.get('2026-12-22');
    expect(goalProgress(day, 'all')).toBe(6);
    expect(currentStreak(state.activityDays, '2026-12-23', 'all').length).toBe(0);
  });

  it('keeps only five practice answers in attempt history', () => {
    const changes = Array.from({ length: 6 }, (_, index) => change({
      kind: 'answer' as const,
      id: `answer-${index}`,
      questionId: 'question-a',
      correct: index !== 1,
      practice: true,
      at: at + index,
    }));
    const attempts = reduceQuizProgress(changes).attempts;
    expect(attempts['question-a']).toEqual([false, true, true, true, true]);
    expect(questionWeight(attempts, 'question-a')).toBe(2);
  });

  it('keeps recent answers separate from practice history', () => {
    const state = reduceQuizProgress([
      change({ kind: 'answer', id: 'practice', questionId: 'q', correct: false, practice: true }),
      change({ kind: 'answer', id: 'recency', questionId: 'q', correct: true, practice: false, at: at + 1 }),
    ]);
    expect(state.attempts.q).toEqual([false]);
    expect(state.recentAnswers.q).toEqual({ correct: true, answeredAt: at + 1 });
  });
});
