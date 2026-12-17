import type { TypedAnswer } from './questions';

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/\p{Dash_Punctuation}/gu, ' ').trim().replace(/\s+/gu, ' ').toLowerCase();
}

export function gradeTypedAnswer(answer: TypedAnswer, response: string): boolean {
  const clean = (text: string) => normalize(answer.format === 'president-name' ? text.replaceAll('.', '') : text);
  const normalized = clean(response);
  return normalized !== '' && answer.accepted.some(value => clean(value) === normalized);
}
