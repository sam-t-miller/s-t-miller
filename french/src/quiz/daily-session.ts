import { regions } from './country-regions';
import { isDateKey } from './daily-date';
import { maoriChapters, type MaoriPasses } from './maori-course';
import { populations } from './population/populations';
import { allQuizQuestions } from './questions';
import { chooseDailyQuestionsForDate, dailyLength, type RandomQuizQuestion } from './random-questions';
import type { DailyActivity } from './activity-storage';
import { historyYears } from './history/questions';
import { presidentialTerms } from './history/president-questions';
import { quizIds } from './activity-quizzes';

type SavedQuestion =
  | { kind: 'typed'; id: string }
  | { kind: 'maori'; group: string; id: string; direction: 'en-mi' | 'mi-en' }
  | { kind: 'country-finder'; region: string; targets: string[] }
  | Extract<RandomQuizQuestion, { kind: 'history' | 'timeline' | 'population' }>;

export type Feedback = 'correct' | 'incorrect' | 'revealed';
export type MapMiss = { code: string | null; x: number; y: number };
export type MapDraft = { found: string[]; miss: MapMiss | null };
export type OrderingDraft = { ranks: (number | null)[]; score: number | null };
export type HistoryDraft = { year: number; revealed: boolean };
export type DailyStep =
  | { kind: 'typed' | 'maori'; response: string; term?: number; feedback?: Feedback }
  | ({ kind: 'country-finder' } & MapDraft)
  | ({ kind: 'population' | 'timeline' } & OrderingDraft)
  | ({ kind: 'history' } & HistoryDraft);

export interface DailySession {
  version: 1;
  day: string;
  attemptId: string;
  revision: number;
  resultAt?: number;
  questions: SavedQuestion[];
  phase: 'first' | 'offer' | 'retry' | 'finished';
  current: number;
  firstResults: boolean[];
  retryResults: boolean[];
  step: DailyStep | null;
  pendingActivity: DailyActivity[];
}

const maoriGroups = maoriChapters.flatMap(chapter => chapter.groups);
const typedQuestions = new Map(allQuizQuestions.map(question => [question.id, question]));

function encodeQuestion(question: RandomQuizQuestion): SavedQuestion {
  switch (question.kind) {
    case 'typed': return { kind: 'typed', id: question.question.id };
    case 'maori': return {
      kind: 'maori', group: maoriGroups.find(group => group.words.includes(question.word))!.id,
      id: question.word.id, direction: question.direction,
    };
    case 'country-finder': return { kind: question.kind, region: question.region.name, targets: question.targets };
    default: return question;
  }
}

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
const headline = (value: unknown) => object(value) && typeof value.title === 'string' && typeof value.summary === 'string';
const year = (value: unknown): value is number => typeof value === 'number' && historyYears.includes(value);

export function decodeQuestion(value: unknown): RandomQuizQuestion | undefined {
  if (!object(value)) return;
  switch (value.kind) {
    case 'typed': {
      const question = typeof value.id === 'string' ? typedQuestions.get(value.id) : undefined;
      if (question) return { kind: 'typed', question };
      return;
    }
    case 'maori': {
      if (value.direction !== 'en-mi' && value.direction !== 'mi-en') return;
      const word = maoriGroups.find(group => group.id === value.group)?.words.find(word => word.id === value.id);
      if (word) return { kind: 'maori', word, direction: value.direction };
      return;
    }
    case 'country-finder': {
      const region = regions.find(region => region.name === value.region);
      const targets = value.targets;
      if (region && Array.isArray(targets) && targets.length >= 1 && targets.length <= 4
        && new Set(targets).size === targets.length && targets.every(code => region.codes.includes(code))) {
        return { kind: 'country-finder', region, targets };
      }
      return;
    }
    case 'population':
      if (Array.isArray(value.countries) && value.countries.length === 5 && value.countries.every(country =>
        object(country) && typeof country.code === 'string' && Object.hasOwn(populations, country.code)
        && country.rank === null && integer(country.correctRank, 1, 5))
        && new Set(value.countries.map(country => country.code)).size === 5
        && new Set(value.countries.map(country => country.correctRank)).size === 5) return value as RandomQuizQuestion;
      return;
    case 'timeline':
      if (Array.isArray(value.events) && value.events.length === 5
        && value.events.every(event => object(event) && year(event.year) && headline(event))
        && new Set(value.events.map(event => event.year)).size === 5) return value as RandomQuizQuestion;
      return;
    case 'history':
      if (year(value.year) && Array.isArray(value.clues) && value.clues.length > 0
        && value.clues.length <= 3 && value.clues.every(headline)) return value as RandomQuizQuestion;
  }
}

export function createDailySession(day: string, passes?: MaoriPasses, replay?: DailySession): DailySession {
  return {
    version: 1, day, attemptId: crypto.randomUUID(), revision: 0,
    questions: replay?.questions ?? chooseDailyQuestionsForDate(day, passes).map(encodeQuestion),
    phase: 'first', current: 0, firstResults: [], retryResults: [], step: null, pendingActivity: [],
  };
}

export const missedIndices = (session: DailySession) =>
  session.firstResults.flatMap((correct, index) => correct ? [] : [index]);
export const currentResults = (session: DailySession) =>
  session.phase === 'retry' ? session.retryResults : session.firstResults;
export const isLocked = (session: DailySession) => currentResults(session).length > session.current;
export const questionIndex = (session: DailySession) =>
  session.phase === 'retry' ? missedIndices(session)[session.current] : session.current;
export const scoreOf = (results: boolean[]) => results.filter(Boolean).length;

export function gradeDailyStep(session: DailySession, step: DailyStep, correct: boolean, effects: DailyActivity[]): DailySession {
  if (isLocked(session) || (session.phase !== 'first' && session.phase !== 'retry')) return session;
  const field = session.phase === 'first' ? 'firstResults' : 'retryResults';
  return { ...session, step, [field]: [...session[field], correct], pendingActivity: [...session.pendingActivity, ...effects] };
}

export function nextDailyStep(session: DailySession): DailySession {
  if (!isLocked(session) || (session.phase !== 'first' && session.phase !== 'retry')) return session;
  const last = session.phase === 'first' ? dailyLength : missedIndices(session).length;
  if (session.current + 1 < last) return { ...session, current: session.current + 1, step: null };
  const offer = session.phase === 'first' && missedIndices(session).length > 0;
  return { ...session, phase: offer ? 'offer' : 'finished', current: 0, step: null };
}

function validStep(step: unknown, question: RandomQuizQuestion, locked: boolean) {
  if (step === null) return !locked;
  if (!object(step) || step.kind !== question.kind) return false;
  switch (question.kind) {
    case 'typed':
    case 'maori':
      return typeof step.response === 'string'
        && (step.term === undefined || (question.kind === 'typed' && !!question.question.termRange
          && integer(step.term, 0, presidentialTerms.length - 1)))
        && (locked ? ['correct', 'incorrect', 'revealed'].some(result => result === step.feedback) : step.feedback === undefined);
    case 'history': return integer(step.year, historyYears[0], historyYears.at(-1)!) && step.revealed === locked;
    case 'population':
    case 'timeline': {
      if (!Array.isArray(step.ranks) || step.ranks.length !== 5) return false;
      const placed = step.ranks.filter(rank => rank !== null);
      return placed.every(rank => integer(rank, 1, 5)) && new Set(placed).size === placed.length
        && (locked ? placed.length === 5 && integer(step.score, 0, 5) : step.score === null);
    }
    case 'country-finder':
      return Array.isArray(step.found) && step.found.length <= question.targets.length
        && step.found.every((code, index) => code === question.targets[index])
        && (step.miss === null
          ? locked === (step.found.length === question.targets.length)
          : locked && step.found.length < question.targets.length && object(step.miss)
            && (step.miss.code === null || typeof step.miss.code === 'string')
            && Number.isFinite(step.miss.x) && Number.isFinite(step.miss.y));
  }
}

export function parseDailySession(value: unknown, day: string): DailySession | undefined {
  if (!object(value) || value.version !== 1 || value.day !== day || !isDateKey(day)
    || typeof value.attemptId !== 'string' || !/^[\da-f-]{36}$/i.test(value.attemptId)
    || !integer(value.revision, 0, Number.MAX_SAFE_INTEGER - 1)
    || (value.resultAt !== undefined && !integer(value.resultAt, 0, Number.MAX_SAFE_INTEGER))
    || !Array.isArray(value.questions) || value.questions.length !== dailyLength
    || !Array.isArray(value.firstResults) || !Array.isArray(value.retryResults)
    || ![...value.firstResults, ...value.retryResults].every(result => typeof result === 'boolean')
    || !integer(value.current, 0, dailyLength - 1)
    || !Array.isArray(value.pendingActivity) || !value.pendingActivity.every(effect => object(effect)
      && typeof effect.id === 'string' && effect.id.startsWith(value.attemptId + ':')
      && isDateKey(effect.date) && quizIds.some(quiz => quiz === effect.quiz)
      && integer(effect.credits, 0, 1) && typeof effect.dailyComplete === 'boolean'
      && (effect.at === undefined || integer(effect.at, 0, Number.MAX_SAFE_INTEGER)))) return;

  const questions = value.questions.map(decodeQuestion);
  if (questions.some(question => !question)) return;
  const session = value as unknown as DailySession;
  const misses = missedIndices(session).length;
  if (session.phase === 'first') {
    if (session.retryResults.length || session.firstResults.length < session.current
      || session.firstResults.length > session.current + 1) return;
  } else {
    if (session.firstResults.length !== dailyLength) return;
    if (session.phase === 'retry') {
      if (session.current >= misses || session.retryResults.length < session.current
        || session.retryResults.length > session.current + 1) return;
    } else if (session.phase === 'offer') {
      if (session.current !== 0 || session.step !== null) return;
      if (!misses || session.retryResults.length) return;
      return session;
    } else if (session.phase === 'finished') {
      if (session.current !== 0 || session.step !== null
        || (session.retryResults.length !== 0 && session.retryResults.length !== misses)) return;
      return session.resultAt === undefined ? { ...session, resultAt: 0 } : session;
    } else return;
  }
  const question = questions[questionIndex(session)];
  if (question && validStep(session.step, question, isLocked(session))) return session;
}
