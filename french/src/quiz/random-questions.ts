import { chooseHistoryQuestions } from './history/questions';
import { chooseTargets, regions, type Region } from './country-regions';
import { sample } from './sample';
import { allQuizQuestions, quizCategories, type Question } from './questions';

export type RandomQuizQuestion =
  | { readonly kind: 'typed'; readonly question: Question }
  | { readonly kind: 'country-finder'; readonly region: Region; readonly targets: string[] }
  | { readonly kind: 'history'; readonly year: number; readonly clues: string[] };

interface QuestionPool {
  readonly id: string;
  questions: RandomQuizQuestion[];
}

function takeRandom(pool: QuestionPool, random: () => number): RandomQuizQuestion {
  const index = Math.min(pool.questions.length - 1, Math.floor(random() * pool.questions.length));
  return pool.questions.splice(index, 1)[0];
}

export function chooseRandomQuizQuestions(
  count = 10,
  groupId?: string,
  random = Math.random,
): RandomQuizQuestion[] {
  const pools: QuestionPool[] = quizCategories
    .filter(category => !groupId || category.metacategory.id === groupId)
    .map(category => ({
      id: category.id,
      questions: allQuizQuestions
        .filter(question => question.category.id === category.id)
        .map(question => ({ kind: 'typed' as const, question })),
    }))
    .filter(pool => pool.questions.length > 0);

  if (!groupId || groupId === 'geography') {
    pools.push({
      id: 'country-finder',
      questions: regions.map(region => ({
        kind: 'country-finder' as const,
        region,
        targets: chooseTargets(region, random),
      })),
    });
  }

  if (!groupId || groupId === 'history') {
    pools.push({
      id: 'history-headlines',
      questions: chooseHistoryQuestions(random).map(question => ({ kind: 'history' as const, ...question })),
    });
  }

  const targetCount = Math.min(Math.max(0, count), pools.reduce((total, pool) => total + pool.questions.length, 0));
  if (targetCount === 0) return [];

  const selected: RandomQuizQuestion[] = [];
  for (const pool of sample(pools, Math.min(targetCount, pools.length), random)) {
    selected.push(takeRandom(pool, random));
  }

  while (selected.length < targetCount) {
    const available = pools.filter(pool => pool.questions.length > 0);
    const pool = sample(available, 1, random)[0];
    selected.push(takeRandom(pool, random));
  }

  return sample(selected, selected.length, random);
}
