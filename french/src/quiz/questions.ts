import { sample } from './sample';
import { capitals } from './capitals';
import { countryCodes } from './flags';
import { lakes, mountains, parks, passes, ranges, towns } from './new-zealand/places';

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
  readonly mapCode?: string;
  readonly nzLocation?: [longitude: number, latitude: number];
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

const worldCountries: Category = {
  id: 'world-countries',
  name: 'Guess the country',
  metacategory: { id: 'geography', name: 'Geography' },
};

const countryNameAliases: Readonly<Record<string, readonly string[]>> = {
  BS: ['Bahamas'],
  CF: ['CAR'],
  CD: ['Democratic Republic of the Congo', 'DR Congo', 'DRC'],
  CG: ['Republic of the Congo', 'Congo-Brazzaville'],
  CI: ["Côte d'Ivoire", 'Côte d’Ivoire'],
  CV: ['Cabo Verde'],
  CZ: ['Czechia'],
  FM: ['Federated States of Micronesia'],
  GB: ['UK', 'United Kingdom of Great Britain and Northern Ireland'],
  MM: ['Burma'],
  TL: ['Timor-Leste', 'Timor Leste'],
  TR: ['Türkiye'],
  AE: ['UAE'],
  US: ['United States of America', 'USA', 'US', 'America'],
  VA: ['Vatican', 'Holy See'],
};

function countryAnswer(name: string, code: string): Question['answer'] {
  return { kind: 'typed', accepted: [name, ...(countryNameAliases[code] ?? [])] as const };
}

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

const countries = capitals.filter((_, index) => index % 2 === 0).map(name => {
  const code = countryCodes[name];
  if (!code) throw new Error(`Missing ISO country code for ${name}`);
  return { name, code };
});

export const worldFlagQuestions: readonly Question[] = countries.map(({ name, code }) => {
  return {
    id: `flag-${code.toLowerCase()}`,
    category: worldFlags,
    flagCode: code.toLowerCase(),
    clues: [{ id: 'country-flag', kind: 'text', text: `Which country does this flag belong to?` }] as const,
    answer: countryAnswer(name, code),
  } satisfies Question;
});

export const worldCountryQuestions: readonly Question[] = countries.map(({ name, code }) => {
  return {
    id: `map-${code.toLowerCase()}`,
    category: worldCountries,
    mapCode: code,
    clues: [{ id: 'country-map', kind: 'text', text: 'Which country is highlighted?' }] as const,
    answer: countryAnswer(name, code),
  } satisfies Question;
});

const newZealand: Category = {
  id: 'new-zealand',
  name: 'New Zealand',
  metacategory: { id: 'geography', name: 'Geography' },
};

const nzPlaces = [
  ['town or city', towns],
  ['mountain pass', passes],
  ['mountain', mountains],
  ['mountain range', ranges],
  ['national park', parks],
  ['lake', lakes],
] as const;

export const newZealandQuestions: readonly Question[] = nzPlaces.flatMap(([kind, places]) =>
  places.map(([name, longitude, latitude, ...aliases]): Question => ({
    id: `nz-${name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/gu, '-')}`,
    category: newZealand,
    nzLocation: [longitude, latitude],
    clues: [{ id: 'nz-map', kind: 'text', text: `Which ${kind} is marked?` }],
    answer: { kind: 'typed', accepted: [name, ...aliases] },
  })),
);

export const quizCategories = [worldFlags, worldCountries, worldCapitals, newZealand] as const;
export const quizGroups = [...new Map(quizCategories.map(category => [
  category.metacategory.id,
  category.metacategory,
])).values()];
export interface QuizExperience {
  readonly id: string;
  readonly groupId: string;
  readonly categoryId?: string;
  readonly href?: string;
}

export const quizExperiences: readonly QuizExperience[] = [
  ...quizCategories.map(category => ({
    id: category.id,
    groupId: category.metacategory.id,
    categoryId: category.id,
  })),
  { id: 'country-finder', groupId: 'geography', href: '/quiz/countries.html' },
  { id: 'history-headlines', groupId: 'history', href: '/quiz/history.html' },
];

export function chooseRandomQuizExperience(groupId?: string, random = Math.random): QuizExperience {
  const pool = groupId
    ? quizExperiences.filter(experience => experience.groupId === groupId)
    : quizExperiences;
  if (pool.length === 0) throw new RangeError(`No quiz experiences for ${groupId}`);
  return pool[Math.floor(random() * pool.length)];
}

export const allQuizQuestions: readonly Question[] = [
  ...worldCapitalQuestions, ...worldFlagQuestions, ...worldCountryQuestions, ...newZealandQuestions,
];

export const newZealandCapital = worldCapitalQuestions.find(question => question.id === 'capital-new-zealand')!;

export function chooseQuizQuestions(count = 10, random = Math.random, categoryId = 'world-capitals'): Question[] {
  const pool = categoryId === 'random'
    ? allQuizQuestions
    : allQuizQuestions.filter(question =>
      question.category.id === categoryId || question.category.metacategory.id === categoryId,
    );
  const targetCount = Math.min(Math.max(0, count), pool.length);
  if (targetCount === 0) return [];

  // Random sessions should expose every quiz type in the selected pool when
  // the requested count allows it, then fill the rest from the whole pool.
  const categoryIds = [...new Set(pool.map(question => question.category.id))];
  const categoryOrder = sample(categoryIds, categoryIds.length, random);
  const selected = categoryOrder.slice(0, targetCount).flatMap(id => {
    const categoryPool = pool.filter(question => question.category.id === id);
    return sample(categoryPool, 1, random);
  });
  const selectedIds = new Set(selected.map(question => question.id));
  const remaining = pool.filter(question => !selectedIds.has(question.id));
  return [...selected, ...sample(remaining, targetCount - selected.length, random)];
}
