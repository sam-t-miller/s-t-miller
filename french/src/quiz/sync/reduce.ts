import { emptyCounts, type ActivityDay, type AnswerCounts, type AnswerSource, type QuizId } from '../activity';
import type { Attempts } from '../progress';
import type { QuizProgressChange } from './changes';

export interface RecentAnswer {
  correct: boolean;
  answeredAt: number;
}

export interface DailyResult {
  id: string;
  attemptId: string;
  first: number;
  final: number;
  total: number;
  at: number;
}

export interface ReducedQuizProgress {
  changes: QuizProgressChange[];
  activityDays: ReadonlyMap<string, ActivityDay>;
  attempts: Attempts;
  recentAnswers: Readonly<Record<string, RecentAnswer>>;
  maoriPasses: Readonly<Record<string, boolean>>;
  flags: ReadonlySet<string>;
  dailyResults: ReadonlyMap<string, DailyResult>;
}

const sources: AnswerSource[] = ['direct', 'random', 'daily'];

export function reduceQuizProgress(input: readonly QuizProgressChange[]): ReducedQuizProgress {
  const unique = new Map<string, QuizProgressChange>();
  for (const change of input) {
    const previous = unique.get(change.id);
    if (!previous || stableJson(change) < stableJson(previous)) unique.set(change.id, change);
  }
  const changes = [...unique.values()].sort((left, right) => left.at - right.at || compareText(left.id, right.id));

  const activityDays = new Map<string, ActivityDay>();
  const seedCounts = new Map<string, number>();
  const answerEvents = new Map<string, { at: number; id: string; correct: boolean; practice: boolean }[]>();
  const seedHistories = new Map<string, Extract<QuizProgressChange, { kind: 'seedHistory' }>>();
  const recentAnswers: Record<string, RecentAnswer> = {};
  const recentIds = new Map<string, string>();
  const maoriPasses: Record<string, boolean> = {};
  const flags = new Map<string, Extract<QuizProgressChange, { kind: 'flag' }>>();
  const dailyResults = new Map<string, DailyResult>();

  function dayFor(date: string): ActivityDay {
    let day = activityDays.get(date);
    if (!day) {
      day = { date, correct: {}, dailyComplete: false };
      activityDays.set(date, day);
    }
    return day;
  }

  function countsFor(day: ActivityDay, quiz: QuizId): AnswerCounts {
    let counts = day.correct[quiz];
    if (!counts) {
      counts = { ...emptyCounts };
      day.correct[quiz] = counts;
    }
    return counts;
  }

  for (const change of changes) {
    switch (change.kind) {
      case 'seedCount': {
        const key = `${change.date}\0${change.quiz}\0${change.source}`;
        seedCounts.set(key, Math.max(seedCounts.get(key) ?? 0, change.count));
        break;
      }
      case 'credit':
        countsFor(dayFor(change.date), change.quiz)[change.source]++;
        break;
      case 'dailyComplete':
        dayFor(change.day).dailyComplete = true;
        break;
      case 'dailyResult': {
        const previous = dailyResults.get(change.day);
        if (!previous || change.at > previous.at || (change.at === previous.at && change.id > previous.id)) {
          dailyResults.set(change.day, {
            id: change.id,
            attemptId: change.attemptId,
            first: change.first,
            final: change.final,
            total: change.total,
            at: change.at,
          });
        }
        break;
      }
      case 'answer': {
        const events = answerEvents.get(change.questionId) ?? [];
        events.push({ at: change.at, id: change.id, correct: change.correct, practice: change.practice });
        answerEvents.set(change.questionId, events);
        break;
      }
      case 'seedHistory': {
        const previous = seedHistories.get(change.questionId);
        if (!previous || compareSeedHistory(change, previous) > 0) seedHistories.set(change.questionId, change);
        break;
      }
      case 'pass':
        maoriPasses[`${change.scope}:${change.direction}`] = true;
        break;
      case 'flag': {
        const previous = flags.get(change.questionId);
        if (!previous || change.at > previous.at || (change.at === previous.at && change.id > previous.id)) {
          flags.set(change.questionId, change);
        }
        break;
      }
    }
  }

  for (const [key, count] of seedCounts) {
    const [date, quiz, source] = key.split('\0') as [string, QuizId, AnswerSource];
    countsFor(dayFor(date), quiz)[source] += count;
  }

  const attempts: Record<string, readonly boolean[]> = {};
  for (const questionId of new Set([...seedHistories.keys(), ...answerEvents.keys()])) {
    const seeded = seedHistories.get(questionId);
    const practice = (answerEvents.get(questionId) ?? []).filter(answer => answer.practice)
      .sort((left, right) => left.at - right.at || compareText(left.id, right.id));
    const outcomes = [...(seeded?.outcomes ?? []), ...practice.map(answer => answer.correct)].slice(-5);
    if (outcomes.length) attempts[questionId] = outcomes;
    if (seeded) {
      recentAnswers[questionId] = { correct: seeded.outcomes.at(-1) ?? false, answeredAt: seeded.lastAnsweredAt };
      recentIds.set(questionId, seeded.id);
    }
    for (const answer of answerEvents.get(questionId) ?? []) {
      const previous = recentAnswers[questionId];
      const previousId = recentIds.get(questionId);
      if (!previous || answer.at > previous.answeredAt || (answer.at === previous.answeredAt && answer.id > (previousId ?? ''))) {
        recentAnswers[questionId] = { correct: answer.correct, answeredAt: answer.at };
        recentIds.set(questionId, answer.id);
      }
    }
  }

  return {
    changes,
    activityDays,
    attempts,
    recentAnswers,
    maoriPasses,
    flags: new Set([...flags.values()].filter(flag => flag.enabled).map(flag => flag.questionId)),
    dailyResults,
  };
}

function compareSeedHistory(
  left: Extract<QuizProgressChange, { kind: 'seedHistory' }>,
  right: Extract<QuizProgressChange, { kind: 'seedHistory' }>,
) {
  return left.lastAnsweredAt - right.lastAnsweredAt
    || left.outcomes.length - right.outcomes.length
    || compareText(right.id, left.id);
}

function compareText(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function stableJson(change: QuizProgressChange) {
  return JSON.stringify(change, Object.keys(change).sort());
}
