import type { PresidentialTermRange } from './history/president-questions';
import type { Question, TypedAnswer } from './questions';

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/\p{Dash_Punctuation}/gu, ' ').trim().replace(/\s+/gu, ' ').toLowerCase();
}

export function gradeTypedAnswer(answer: TypedAnswer, response: string): boolean {
  if (answer.format === 'element-symbol') {
    const normalized = response.trim().toLowerCase();
    return normalized !== '' && answer.accepted.some(value => value.toLowerCase() === normalized);
  }
  const clean = (text: string) => normalize(answer.format === 'president-name' ? text.replaceAll('.', '') : text);
  const normalized = clean(response);
  return normalized !== '' && answer.accepted.some(value => clean(value) === normalized);
}

export function gradeQuestion(question: Question, response: string | PresidentialTermRange): boolean {
  if (question.termRange) {
    return typeof response !== 'string'
      && response[0] === question.termRange[0]
      && response[1] === question.termRange[1];
  }
  return typeof response === 'string' && gradeTypedAnswer(question.answer, response);
}
