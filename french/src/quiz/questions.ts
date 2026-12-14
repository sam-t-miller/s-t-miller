import { capitals } from './capitals';
import { countryCodes } from './flags';

export interface Category {
  readonly id: string;
  readonly name: string;
  readonly metacategory: { readonly id: string; readonly name: string };
}

export interface TextClue {
  readonly id: string;
  readonly kind: 'text';
  readonly text: string;
}

export interface TypedAnswer {
  readonly kind: 'typed';
  readonly accepted: readonly [string, ...string[]];
}

export interface Question {
  readonly id: string;
  readonly category: Category;
  readonly clues: readonly [TextClue, ...TextClue[]];
  readonly answer: TypedAnswer;
  readonly flagCode?: string;
}

const worldCapitals: Category = {
  id: 'world-capitals',
  name: 'World capitals',
  metacategory: { id: 'geography', name: 'Geography' },
};

export const worldFlags: Category = {
  id: 'world-flags',
  name: 'World flags',
  metacategory: { id: 'geography', name: 'Geography' },
};

export const worldCapitalQuestions: readonly Question[] = Array.from(
  { length: capitals.length / 2 },
  (_, index) => {
    const country = capitals[index * 2];
    const capital = capitals[index * 2 + 1];
    return {
      id: `capital-${country.toLowerCase().replace(/[^a-z0-9]+/gu, '-')}`,
      category: worldCapitals,
      clues: [{ id: 'country-name', kind: 'text', text: `What is the capital of ${country}?` }] as const,
      answer: { kind: 'typed', accepted: [capital] as const },
    } satisfies Question;
  },
);

export const worldFlagQuestions: readonly Question[] = capitals.filter((_, index) => index % 2 === 0).map(country => {
  const code = countryCodes[country];
  if (!code) throw new Error(`Missing ISO country code for ${country}`);
  return {
    id: `flag-${code.toLowerCase()}`,
    category: worldFlags,
    flagCode: code.toLowerCase(),
    clues: [{ id: 'country-flag', kind: 'text', text: `Which country does this flag belong to?` }] as const,
    answer: { kind: 'typed', accepted: [country] as const },
  } satisfies Question;
});

export const quizCategories = [worldCapitals, worldFlags] as const;
export const allQuizQuestions: readonly Question[] = [...worldCapitalQuestions, ...worldFlagQuestions];

export const newZealandCapital = worldCapitalQuestions.find(question => question.id === 'capital-new-zealand')!;

export function chooseQuizQuestions(count = 10, random = Math.random, categoryId = 'world-capitals'): Question[] {
  const pool = categoryId === 'random'
    ? allQuizQuestions
    : allQuizQuestions.filter(question => question.category.id === categoryId);
  const shuffled = [...pool];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled.slice(0, Math.min(count, shuffled.length));
}
