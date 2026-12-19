import type { Category, Question } from '../questions';
import { presidencies, type Presidency } from './presidents';

export const presidents: Category = {
  id: 'presidents',
  name: 'Presidents',
  metacategory: { id: 'history', name: 'History' },
};

export type PresidentMode = 'name' | 'years';
export type PresidentialTermRange = readonly [first: number, last: number];

const termStarts = presidencies.flatMap(({ terms }) => terms.map(term => term.start));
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
  const { name, tenure, terms } = presidency;
  const start = terms[0].start;
  const nextStart = presidencies[index + 1]?.terms[0].start ?? 'present';
  const id = `president-${start.replaceAll(' ', '-').toLowerCase()}`;
  const nameQuestion: Question = {
    id: `${id}-name`, reverseId: `${id}-years-1`, category: presidents, presidentMode: 'name',
    clues: [{ kind: 'text', id: 'dates', text: `${start} – ${nextStart}` }],
    answer: { kind: 'typed', format: 'president-name', accepted: nameAnswers(presidency) },
  };
  const termQuestions = terms.map(({ start: date, clues }, termOffset): Question => {
    const term = presidentialTerms[termStarts.indexOf(date)];
    const label = terms.length === 1
      ? `${name} · ${tenure ?? 'presidency'}`
      : `${name} · ${['first', 'second', 'third', 'fourth'][termOffset] ?? `${termOffset + 1}th`} term`;
    return {
      id: `${id}-years-${termOffset + 1}`,
      reverseId: `${id}-name`,
      category: presidents,
      presidentMode: 'years',
      clues: [
        { kind: 'text', id: 'name', text: label },
        { kind: 'text', id: 'event-0', text: clues[0] },
        { kind: 'text', id: 'event-1', text: clues[1] },
        { kind: 'text', id: 'event-2', text: clues[2] },
      ],
      termRange: [term.index, term.index],
      answer: { kind: 'typed', accepted: [term.label] },
    };
  });
  return [nameQuestion, ...termQuestions];
});
