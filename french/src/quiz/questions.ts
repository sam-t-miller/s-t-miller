import type { AnswerQuizId } from './quiz-submission';
import { questionWeight, type Attempts } from './progress';
import { sample } from './sample';
import { presidentQuestions, presidents, type PresidentMode, type PresidentialTermRange } from './history/president-questions';
import { capitals } from './capitals';
import { countryCodes } from './flags';
import { newZealandPlaceDifficulty, type NewZealandDifficulty } from './new-zealand/difficulty';
import { lakes, mountains, parks, passes, ranges, towns } from './new-zealand/places';
import { elementDirections, periodicElements, type ElementDirection, type ElementRecall } from './periodic-table/elements';
import { geographyRegionForCode, type GeographyRegion } from './geography-regions';

export interface Category {
  readonly id: AnswerQuizId;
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
  readonly format?: 'president-name' | 'element-symbol';
  readonly accepted: readonly [string, ...string[]];
}

export type NewZealandPlaceIcon = 'town' | 'mountain' | 'park' | 'lake';

export interface Question {
  readonly id: string;
  readonly category: Category;
  readonly clues: readonly [TextClue, ...TextClue[]];
  readonly answer: TypedAnswer;
  readonly presidentMode?: PresidentMode;
  readonly termRange?: PresidentialTermRange;
  readonly reverseId?: string;
  readonly flagCode?: string;
  readonly mapCode?: string;
  readonly geographyRegion?: GeographyRegion;
  readonly nzLocation?: [longitude: number, latitude: number];
  readonly nzPlaceType?: string;
  readonly nzPlaceIcon?: NewZealandPlaceIcon;
  readonly elementRecall?: ElementRecall;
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
    const code = countryCodes[country];
    if (!code) throw new Error(`Missing ISO country code for ${country}`);
    const geographyRegion = geographyRegionForCode(code);
    if (!geographyRegion) throw new Error(`Missing geography region for ${country}`);
    return {
      id: `capital-${country.toLowerCase().replace(/[^a-z0-9]+/gu, '-')}`,
      category: worldCapitals,
      geographyRegion,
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
  const geographyRegion = geographyRegionForCode(code);
  if (!geographyRegion) throw new Error(`Missing geography region for ${name}`);
  return {
    id: `map-${code.toLowerCase()}`,
    category: worldCountries,
    mapCode: code,
    geographyRegion,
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
  ['town or city', 'town', towns],
  ['mountain pass', 'mountain', passes],
  ['mountain', 'mountain', mountains],
  ['mountain range', 'mountain', ranges],
  ['national park', 'park', parks],
  ['lake', 'lake', lakes],
] as const;

export const newZealandQuestions: readonly Question[] = nzPlaces.flatMap(([kind, icon, places]) =>
  places.map(([name, longitude, latitude, ...aliases]): Question => ({
    id: `nz-${name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/gu, '-')}`,
    category: newZealand,
    nzLocation: [longitude, latitude],
    nzPlaceType: kind,
    nzPlaceIcon: icon,
    clues: [{ id: 'nz-map', kind: 'text', text: `Which ${kind} is marked?` }],
    answer: { kind: 'typed', accepted: [name, ...aliases] },
  })),
);

const periodicTable: Category = {
  id: 'periodic-table',
  name: 'Periodic table',
  metacategory: { id: 'science', name: 'Science' },
};

export const periodicTableQuestions: readonly Question[] = periodicElements.flatMap(element =>
  elementDirections.map(({ id: direction }): Question => ({
    id: `element-${element.atomicNumber}-${direction}`,
    category: periodicTable,
    elementRecall: { element, direction },
    clues: [{ id: 'element', kind: 'text', text: direction === 'symbol-to-name' ? element.symbol : element.name }],
    answer: direction === 'symbol-to-name'
      ? { kind: 'typed', accepted: [element.name, ...element.aliases] }
      : { kind: 'typed', format: 'element-symbol', accepted: [element.symbol] },
  })),
);

export const quizCategories = [worldFlags, worldCountries, worldCapitals, newZealand, presidents, periodicTable] as const;
export const quizGroups = [
  ...new Map(quizCategories.map(category => [category.metacategory.id, category.metacategory])).values(),
  { id: 'languages', name: 'Languages' },
];
export const allQuizQuestions: readonly Question[] = [
  ...worldCapitalQuestions, ...worldFlagQuestions, ...worldCountryQuestions, ...newZealandQuestions, ...presidentQuestions,
  ...periodicTableQuestions,
];

export const newZealandCapital = worldCapitalQuestions.find(question => question.id === 'capital-new-zealand')!;

export type QuizOption = NewZealandDifficulty | PresidentMode | ElementDirection;

export function getEligibleQuizQuestions(
  categoryId = 'world-capitals', attempts: Attempts = {}, option: QuizOption = 'all',
  flaggedIds?: ReadonlySet<string>, geographyRegion?: GeographyRegion,
): Question[] {
  const pool = categoryId === 'random'
    ? allQuizQuestions
    : allQuizQuestions.filter(question =>
      question.category.id === categoryId || question.category.metacategory.id === categoryId,
    );
  return pool.filter(question => {
    if (flaggedIds && !flaggedIds.has(question.id)) return false;
    if (questionWeight(attempts, question.id) === 0) return false;
    if (geographyRegion && question.geographyRegion !== geographyRegion
      && !(geographyRegion === 'north-america' && question.geographyRegion === 'central-america')) return false;
    if (option === 'all') return true;
    if (categoryId === presidents.id) return question.presidentMode === option;
    if (categoryId === newZealand.id) return newZealandPlaceDifficulty(question.answer.accepted[0]) === option;
    if (categoryId === periodicTable.id) return question.elementRecall?.direction === option;
    return true;
  });
}

export function chooseQuizQuestions(
  count = 10, random = Math.random, categoryId = 'world-capitals', attempts: Attempts = {},
  option: QuizOption = 'all', flaggedIds?: ReadonlySet<string>, recent?: ReadonlySet<string>,
  geographyRegion?: GeographyRegion,
): Question[] {
  const eligible = getEligibleQuizQuestions(categoryId, attempts, option, flaggedIds, geographyRegion);
  return sample(eligible, count, random, question => questionWeight(attempts, question.id),
    question => recent?.has(question.id) ?? false);
}
