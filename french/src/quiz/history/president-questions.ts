import type { Category, Question } from '../questions';
import { presidencies, type Presidency } from './presidents';

export const presidents: Category = {
  id: 'presidents',
  name: 'Presidents',
  metacategory: { id: 'history', name: 'History' },
};

export type PresidentMode = 'name' | 'years';
export type PresidentialTermRange = readonly [first: number, last: number];

const termStarts = presidencies.flatMap(({ start, laterTermStarts = [] }) => [start, ...laterTermStarts]);
export const presidentialTerms = termStarts.map((start, index) => {
  const end = termStarts[index + 1];
  const startYear = Number(start.slice(-4));
  const endYear = end ? Number(end.slice(-4)) : undefined;
  // Use months when a year alone would hide a partial term's span.
  const label = end && endYear === startYear
    ? `${start.split(' ')[1]}–${end.split(' ')[1]} ${startYear}`
    : `${startYear}–${endYear ?? 'present'}`;
  return { index, startYear, endYear, label };
});

function surname(name: string) {
  return name.endsWith('Van Buren') ? 'Van Buren' : name.split(' ').at(-1)!;
}

function nameAnswers({ name, aliases = [] }: Presidency): [string, ...string[]] {
  const last = surname(name);
  // Check the whole catalog, even if the other president is absent from this round.
  const shared = presidencies.some(other => other.name !== name && surname(other.name) === last);
  const answers: [string, ...string[]] = [name, ...aliases];
  if (!shared) answers.push(last);
  if (name.includes('.') && last !== 'Bush') answers.push(name.split(' ')[0] + ' ' + last);
  return answers;
}

export const presidentQuestions = presidencies.flatMap((presidency, index): Question[] => {
  const { name, start, tenure, events, laterTermStarts = [] } = presidency;
  const nextStart = presidencies[index + 1]?.start ?? 'present';
  const id = `president-${start.replaceAll(' ', '-').toLowerCase()}`;
  const nameQuestion: Question = {
    id: `${id}-name`, reverseId: `${id}-years-1`, category: presidents, presidentMode: 'name',
    clues: [{ kind: 'text', id: 'dates', text: `${start} – ${nextStart}` }],
    answer: { kind: 'typed', format: 'president-name', accepted: nameAnswers(presidency) },
  };
  const termCount = laterTermStarts.length + 1;
  const terms = Array.from({ length: termCount }, (_, termOffset) => {
    const date = termOffset === 0 ? start : laterTermStarts[termOffset - 1];
    const term = presidentialTerms[termStarts.indexOf(date)];
    const label = termCount === 1
      ? `${name} · ${tenure ?? 'presidency'}`
      : `${name} · ${['first', 'second', 'third', 'fourth'][termOffset] ?? `${termOffset + 1}th`} term`;
    return {
      id: `${id}-years-${termOffset + 1}`,
      reverseId: `${id}-name`,
      category: presidents,
      presidentMode: 'years' as const,
      clues: [
        { kind: 'text' as const, id: 'name', text: label },
        ...events.map((text, eventIndex) => ({ kind: 'text' as const, id: `event-${eventIndex}`, text })),
      ] as Question['clues'],
      termRange: [term.index, term.index] as PresidentialTermRange,
      answer: { kind: 'typed' as const, accepted: [term.label] as [string, ...string[]] },
    };
  });
  return [nameQuestion, ...terms];
});
