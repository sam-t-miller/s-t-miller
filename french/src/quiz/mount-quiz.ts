import { mount, type Component } from 'svelte';
import AppUpdate from '../shared/AppUpdate.svelte';
import QuizGoalToast from './QuizGoalToast.svelte';

export function mountQuiz(quiz: Component, handlesUpdates = false) {
  mount(QuizGoalToast, { target: document.body });
  mount(quiz, { target: document.getElementById('app')! });
  if (!handlesUpdates && import.meta.env.PROD) mount(AppUpdate, { target: document.body });
}
