import { chooseHistoryQuestions, historyId } from './history/questions';
import { createCountryQuiz, finderId, type Region } from './country-regions';
import { questionWeight, type Attempts } from './progress';
import { createRound as createPopulationRound, type Country } from './population/round';
import { sample } from './sample';
import { allQuizQuestions, quizCategories, type Question } from './questions';

type HistoryQuestion = ReturnType<typeof chooseHistoryQuestions>[number];

export type RandomQuizQuestion =
  | { readonly kind: 'typed'; readonly question: Question }
  | { readonly kind: 'country-finder'; readonly region: Region; readonly targets: string[] }
  | { readonly kind: 'population'; readonly countries: Country[] }
  | { readonly kind: 'history'; readonly year: number; readonly clues: HistoryQuestion['clues'] };

interface QuestionPool {
  questions: RandomQuizQuestion[];
}

export function chooseRandomQuizQuestions(
  count = 10,
  groupId?: string,
  random = Math.random,
  attempts: Attempts = {},
): RandomQuizQuestion[] {
  const pools: QuestionPool[] = quizCategories
    .filter(category => !groupId || category.metacategory.id === groupId)
    .map(category => ({
      questions: allQuizQuestions
        .filter(question => question.category.id === category.id)
        .filter(question => questionWeight(attempts, question.id) > 0)
        .map(question => ({ kind: 'typed' as const, question })),
    }))
    .filter(pool => pool.questions.length > 0);

  if (!groupId || groupId === 'geography') {
    pools.push({ questions: [{ kind: 'population', countries: createPopulationRound(random) }] });
    pools.push({
      questions: createCountryQuiz(random, attempts).map(({ region, targets }) => ({
        kind: 'country-finder' as const, region, targets,
      })),
    });
  }

  if (!groupId || groupId === 'history') {
    pools.push({
      questions: chooseHistoryQuestions(random, attempts).map(question => ({ kind: 'history' as const, ...question })),
    });
  }

  const eligiblePools = pools.filter(pool => pool.questions.length > 0);

  const targetCount = Math.min(Math.max(0, count), eligiblePools.reduce((total, pool) => total + pool.questions.length, 0));
  if (targetCount === 0) return [];

  const selected: RandomQuizQuestion[] = [];
  for (const pool of sample(eligiblePools, Math.min(targetCount, eligiblePools.length), random)) {
    selected.push(takeRandomQuestion(pool, random, attempts));
  }

  while (selected.length < targetCount) {
    const available = eligiblePools.filter(pool => pool.questions.length > 0);
    const pool = sample(available, 1, random)[0];
    selected.push(takeRandomQuestion(pool, random, attempts));
  }

  return sample(selected, selected.length, random);
}

function takeRandomQuestion(pool: QuestionPool, random: () => number, attempts: Attempts): RandomQuizQuestion {
  const [chosen] = sample(pool.questions, 1, random, question => {
    if (question.kind === 'population') return 1;
    if (question.kind === 'typed') return questionWeight(attempts, question.question.id);
    if (question.kind === 'history') return questionWeight(attempts, historyId(question.year));
    return Math.max(...question.targets.map(code => questionWeight(attempts, finderId(code))));
  });
  // Each draw samples one item. Remove it before the next draw from this pool.
  pool.questions.splice(pool.questions.indexOf(chosen), 1);
  return chosen;
}
