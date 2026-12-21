import { activityQuizzes, type QuizId } from './activity-quizzes';
import type { AnswerSource } from './activity';
import { saveQuizSubmission } from './activity-storage';

export interface RankingResult {
  correct: number;
  total: number;
}

type RankingQuiz = {
  [Id in QuizId]: typeof activityQuizzes[Id]['scoring'] extends 'ranking' ? Id : never;
}[QuizId];

export type AnswerQuizId = Exclude<QuizId, RankingQuiz>;
export type GradedAnswer = [quiz: AnswerQuizId, result: boolean] | [quiz: RankingQuiz, result: RankingResult];

export function submitQuizAnswer(source: AnswerSource, answer: GradedAnswer, dailyComplete = false) {
  const [quiz, result] = answer;
  const correct = typeof result === 'boolean' ? result : result.total > 0 && result.correct === result.total;
  saveQuizSubmission({ quiz, source, credits: Number(correct), dailyComplete });
}
