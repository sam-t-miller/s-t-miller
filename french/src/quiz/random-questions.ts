import { presidents, type PresidentMode } from './history/president-questions';
import { chooseHistoryQuestions, historyId, type HistoryQuestion } from './history/questions';
import { chooseTimelineEvents, type TimelineEvent } from './history/timeline';
import { countryFinderQuestionIds, createCountryQuiz, finderId, type CountryFinderQuestion } from './country-regions';
import { maoriQuestionId, unlockedMaoriItems, type MaoriCourseItem, type MaoriDirection, type MaoriPasses } from './maori-course';
import { questionWeight, type Attempts } from './progress';
import { createRound as createPopulationRound, type Country } from './population/round';
import { sample } from './sample';
import { allQuizQuestions, quizCategories, type Category, type Question } from './questions';
import { dailyDate } from './daily-date';

export type RandomQuizQuestion =
  | { readonly kind: 'typed'; readonly question: Question }
  | ({ readonly kind: 'country-finder' } & Readonly<CountryFinderQuestion>)
  | { readonly kind: 'population'; readonly countries: Country[] }
  | { readonly kind: 'timeline'; readonly events: TimelineEvent[] }
  | ({ readonly kind: 'maori'; readonly direction: MaoriDirection } & MaoriCourseItem)
  | ({ readonly kind: 'history' } & Readonly<HistoryQuestion>);

interface QuestionPool {
  questions: RandomQuizQuestion[];
}

export function randomQuestionIds(question: RandomQuizQuestion): string[] {
  switch (question.kind) {
    case 'typed': return [question.question.id];
    case 'country-finder': return countryFinderQuestionIds(question);
    case 'population': return question.countries.map(country => country.code);
    case 'timeline': return question.events.map(event => String(event.year));
    case 'maori': return [maoriQuestionId(question, question.direction)];
    case 'history': return [historyId(question.year)];
  }
}

const typedPools = quizCategories.flatMap<{ category: Category; presidentMode?: PresidentMode }>(
  category => category.id === presidents.id
    ? [{ category, presidentMode: 'name' }, { category, presidentMode: 'years' }]
    : [{ category }],
);

// Keep the seeded Daily lineup stable while adding Science to the on-demand rounds.
const dailyTypedPools = typedPools.filter(({ category }) => category.id !== 'periodic-table');

export function chooseRandomQuizQuestions(
  count = 10,
  groupId?: string,
  random = Math.random,
  attempts: Attempts = {},
  flaggedIds?: ReadonlySet<string>,
  maoriPasses: MaoriPasses = {},
  recent?: ReadonlySet<string>,
): RandomQuizQuestion[] {
  const pools = createPools(typedPools, groupId, random, attempts, 1, flaggedIds, recent);
  if ((!groupId || groupId === 'languages') && !flaggedIds) {
    pools.push(createMaoriPool(random, maoriPasses));
  }
  return chooseFromPools(pools, count, 1, random, attempts, recent);
}

export const dailyLength = 30;
const dailyMinimum = 2;

export function chooseDailyQuizQuestions(date = new Date(), maoriPasses: MaoriPasses = {}): RandomQuizQuestion[] {
  return chooseDailyQuestionsForDate(dailyDate(date), maoriPasses);
}

export function chooseDailyQuestionsForDate(day: string, maoriPasses: MaoriPasses = {}): RandomQuizQuestion[] {
  let seed = Number(day.replaceAll('-', ''));
  function random() {
    // Mulberry32, a seeded PRNG for repeatable quiz selection.
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), seed | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32;
  }

  const categoryCount = dailyTypedPools.length + 5;
  const generatedCount = dailyLength - (categoryCount - 1) * dailyMinimum;
  const pools = createPools(dailyTypedPools, undefined, random, {}, generatedCount);
  pools.push(
    { questions: Array.from({ length: generatedCount }, () => ({
      kind: 'timeline', events: chooseTimelineEvents(random),
    })) },
    createMaoriPool(random, maoriPasses),
  );
  return chooseFromPools(pools, dailyLength, dailyMinimum, random, {});
}

function createMaoriPool(random: () => number, passed: MaoriPasses): QuestionPool {
  return { questions: unlockedMaoriItems(passed).map(item => ({
    kind: 'maori', ...item, direction: random() < 0.5 ? 'en-mi' : 'mi-en',
  })) };
}

function createPools(
  sources: typeof typedPools,
  groupId: string | undefined,
  random: () => number,
  attempts: Attempts,
  populationCount = 1,
  flaggedIds?: ReadonlySet<string>,
  recent?: ReadonlySet<string>,
) {
  const pools: QuestionPool[] = sources
    .filter(({ category }) => !groupId || category.metacategory.id === groupId)
    .map(({ category, presidentMode }) => ({
      questions: allQuizQuestions
        .filter(question => question.category.id === category.id && question.presidentMode === presidentMode)
        .filter(question => !flaggedIds || flaggedIds.has(question.id))
        .filter(question => questionWeight(attempts, question.id) > 0)
        .map(question => ({ kind: 'typed' as const, question })),
    }))
    .filter(pool => pool.questions.length > 0);

  if (!groupId || groupId === 'geography') {
    if (!flaggedIds) pools.push({ questions: Array.from({ length: populationCount }, () => ({
      kind: 'population', countries: createPopulationRound(random, recent),
    })) });
    if (!flaggedIds) pools.push({
      questions: createCountryQuiz(random, attempts, recent).map(({ region, targets }) => ({
        kind: 'country-finder' as const, region, targets,
      })),
    });
  }

  if ((!groupId || groupId === 'history') && !flaggedIds) {
    pools.push({
      questions: chooseHistoryQuestions(random, attempts, recent).map(question => ({ kind: 'history' as const, ...question })),
    });
  }

  return pools;
}

function chooseFromPools(
  pools: QuestionPool[], count: number, minimum: number, random: () => number, attempts: Attempts,
  recent?: ReadonlySet<string>,
): RandomQuizQuestion[] {
  const wasRecent = recent && ((question: RandomQuizQuestion) => randomQuestionIds(question).some(id => recent.has(id)));
  const eligiblePools = pools.filter(pool => pool.questions.length > 0);
  const targetCount = Math.min(Math.max(0, count), eligiblePools.reduce((total, pool) => total + pool.questions.length, 0));
  if (targetCount === 0) return [];

  const selected: RandomQuizQuestion[] = [];
  for (let pass = 0; pass < minimum; pass++) {
    const available = eligiblePools.filter(pool => pool.questions.length > 0);
    for (const pool of sample(available, targetCount - selected.length, random)) {
      if (pool.questions.length) selected.push(takeRandomQuestion(pool, eligiblePools, random, attempts, wasRecent));
    }
  }

  while (selected.length < targetCount) {
    const available = eligiblePools.filter(pool => pool.questions.length > 0);
    if (!available.length) break;
    const pool = sample(available, 1, random, undefined, wasRecent && (pool => pool.questions.every(wasRecent)))[0];
    selected.push(takeRandomQuestion(pool, eligiblePools, random, attempts, wasRecent));
  }

  return sample(selected, selected.length, random);
}

function takeRandomQuestion(
  pool: QuestionPool, pools: QuestionPool[], random: () => number, attempts: Attempts,
  wasRecent?: (question: RandomQuizQuestion) => boolean,
): RandomQuizQuestion {
  const selected = sample(pool.questions, 1, random, question => {
    if (question.kind === 'typed') return questionWeight(attempts, question.question.id);
    if (question.kind === 'history') return questionWeight(attempts, historyId(question.year));
    if (question.kind === 'country-finder') {
      return Math.max(...question.targets.map(code => questionWeight(attempts, finderId(code))));
    }
    return 1;
  }, wasRecent)[0];
  pool.questions = pool.questions.filter(item => item !== selected);
  if (selected.kind === 'typed' && selected.question.presidentMode) {
    // Either direction gives away later questions about the same presidency.
    const presidency = selected.question.id.replace(/-(?:name|years-\d+)$/, '');
    for (const relatedPool of pools) {
      relatedPool.questions = relatedPool.questions.filter(item =>
        item.kind !== 'typed' || !item.question.presidentMode || !item.question.id.startsWith(`${presidency}-`),
      );
    }
  }
  return selected;
}
