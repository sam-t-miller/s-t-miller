import type { Category, Question } from '../questions';
import { presidencies, type Presidency } from './presidents';

export const presidents: Category = {
  id: 'presidents',
  name: 'Presidents',
  metacategory: { id: 'history', name: 'History' },
};

export type PresidentMode = 'name' | 'years';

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

function yearAnswers(start: string, end: string): [string, ...string[]] {
  const from = start.slice(-4);
  const to = end === 'present' ? end : end.slice(-4);
  const range = `${from}–${to}`;
  if (from === to) return [from, range, `${from} to ${to}`];
  if (to === 'present') return [range, `${from} to present`, `${from}–now`, `${from} to now`];
  return [range, `${from} to ${to}`];
}

export const presidentQuestions = presidencies.flatMap((presidency, index): Question[] => {
  const { name, start, tenure, events } = presidency;
  const end = presidencies[index + 1]?.start ?? 'present';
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
      answer: { kind: 'typed', accepted: yearAnswers(start, end) },
    },
  ];
});
