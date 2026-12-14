import { mount } from 'svelte';
import Quiz from './Quiz.svelte';
import { newZealandCapital } from './questions';

mount(Quiz, {
  target: document.getElementById('app')!,
  props: { question: newZealandCapital },
});
