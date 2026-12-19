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
  flaggedIds?: ReadonlySet<string>,
): RandomQuizQuestion[] {
  const pools: QuestionPool[] = quizCategories
    .filter(category => !groupId || category.metacategory.id === groupId)
    .map(category => ({
      questions: allQuizQuestions
        .filter(question => question.category.id === category.id)
        .filter(question => !flaggedIds || flaggedIds.has(question.id))
        .filter(question => questionWeight(attempts, question.id) > 0)
        .map(question => ({ kind: 'typed' as const, question })),
    }))
    .filter(pool => pool.questions.length > 0);

  if (!groupId || groupId === 'geography') {
    if (!flaggedIds) pools.push({ questions: [{ kind: 'population', countries: createPopulationRound(random) }] });
    if (!flaggedIds) pools.push({
      questions: createCountryQuiz(random, attempts).map(({ region, targets }) => ({
        kind: 'country-finder' as const, region, targets,
      })),
    });
  }

  if ((!groupId || groupId === 'history') && !flaggedIds) {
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
    if (!available.length) break;
    const pool = sample(available, 1, random)[0];
    selected.push(takeRandomQuestion(pool, random, attempts));
  }

  return sample(selected, selected.length, random);
}

function takeRandomQuestion(pool: QuestionPool, random: () => number, attempts: Attempts): RandomQuizQuestion {
  const selected = sample(pool.questions, 1, random, question => {
    if (question.kind === 'population') return 1;
    if (question.kind === 'typed') return questionWeight(attempts, question.question.id);
    if (question.kind === 'history') return questionWeight(attempts, historyId(question.year));
    return Math.max(...question.targets.map(code => questionWeight(attempts, finderId(code))));
  })[0];
  // A presidency can have several term questions. Remove the whole reverse
  // direction for that presidency, so a random round never reveals it later.
  const reverseId = selected.kind === 'typed' ? selected.question.reverseId : undefined;
  const presidentGroup = selected.kind === 'typed' && selected.question.presidentMode
    ? selected.question.id.replace(/-(?:name|years-\d+)$/, '')
    : undefined;
  pool.questions = pool.questions.filter(item =>
    item !== selected && !(item.kind === 'typed' && (
      item.question.id === reverseId
      || (presidentGroup && item.question.presidentMode && item.question.id.startsWith(`${presidentGroup}-`))
    )),
  );
  return selected;
}
