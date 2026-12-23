import { mount, unmount, type Component } from 'svelte';
import AppUpdate from '../shared/AppUpdate.svelte';
import QuizGoalToast from './QuizGoalToast.svelte';
import { isQuizOwner, startQuizSync, subscribeToQuizProgress } from './sync/store';

export function mountQuiz(quiz: Component, handlesUpdates = false) {
  void startQuizSync().then(() => {
    const target = document.getElementById('app')!;
    let owner = isQuizOwner();
    let app = mount(quiz, { target });
    subscribeToQuizProgress(() => {
      if (owner === isQuizOwner()) return;
      owner = isQuizOwner();
      void unmount(app);
      app = mount(quiz, { target });
    });
    mount(QuizGoalToast, { target: document.body });
    if (!handlesUpdates && import.meta.env.PROD) mount(AppUpdate, {
      target: document.body,
      props: { showControls: false },
    });
  });
}
