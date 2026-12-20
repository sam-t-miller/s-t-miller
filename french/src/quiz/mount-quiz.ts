import { mount, type Component } from 'svelte';
import QuizGoalToast from './QuizGoalToast.svelte';

export function mountQuiz(quiz: Component) {
  mount(QuizGoalToast, { target: document.body });
  mount(quiz, { target: document.getElementById('app')! });
}
