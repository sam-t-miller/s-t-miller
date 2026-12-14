import { mount } from 'svelte';
import Quiz from './Quiz.svelte';
import { chooseQuizQuestions } from './questions';

mount(Quiz, {
  target: document.getElementById('app')!,
  props: { questions: chooseQuizQuestions() },
});
