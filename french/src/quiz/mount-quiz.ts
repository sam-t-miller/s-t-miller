import { mount, type Component } from 'svelte';
import QuizGoalToast from './QuizGoalToast.svelte';

export function mountQuiz(quiz: Component) {
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    void navigator.serviceWorker.register('/quiz/sw.js', { scope: '/quiz/', updateViaCache: 'none' })
      .catch((error: unknown) => console.warn('Quiz offline support could not start', error));
  }
  mount(QuizGoalToast, { target: document.body });
  mount(quiz, { target: document.getElementById('app')! });
}
