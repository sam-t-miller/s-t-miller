import type { Category, Question } from '../questions';
import { presidencies, type Presidency } from './presidents';

export const presidents: Category = {
  id: 'presidents',
  name: 'Presidents',
  metacategory: { id: 'history', name: 'History' },
};

export type PresidentMode = 'name' | 'years';
export type PresidentialTermRange = readonly [first: number, last: number];

export const presidentialTermCount = presidencies.reduce((total, presidency) => total + (presidency.termsServed ?? 1), 0);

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

let nextTerm = 0;
export const presidentQuestions = presidencies.flatMap((presidency, index): Question[] => {
  const { name, start, tenure, events, termsServed = 1 } = presidency;
  const end = presidencies[index + 1]?.start ?? 'present';
  const firstYear = start.slice(-4);
  const lastYear = end === 'present' ? end : end.slice(-4);
  const years = firstYear === lastYear ? firstYear : `${firstYear}–${lastYear}`;
  const termRange: PresidentialTermRange = [nextTerm, nextTerm + termsServed - 1];
  nextTerm += termsServed;
  const id = `president-${start.replaceAll(' ', '-').toLowerCase()}`;
  return [
    {
      id: `${id}-name`, reverseId: `${id}-years`, category: presidents, presidentMode: 'name',
      clues: [{ kind: 'text', id: 'dates', text: `${start} – ${end}` }],
      answer: { kind: 'typed', format: 'president-name', accepted: nameAnswers(presidency) },
    },
    {
      id: `${id}-years`, reverseId: `${id}-name`, category: presidents, presidentMode: 'years',
      clues: [
        { kind: 'text', id: 'name', text: tenure ? `${name} · ${tenure}` : name },
        ...events.map((text, i) => ({ kind: 'text' as const, id: `event-${i}`, text })),
      ],
      termRange,
      answer: { kind: 'typed', accepted: [years] },
    },
  ];
});
