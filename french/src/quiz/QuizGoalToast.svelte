<script lang="ts">
  import { onMount } from 'svelte';
  import { quintOut } from 'svelte/easing';
  import { fade, fly } from 'svelte/transition';
  import { dailyGoal, type QuizId } from './activity';
  import { activityQuizzes } from './activity-quizzes';
  import { subscribeToQuizGoal } from './activity-storage';

  const visibleMs = 2600;
  const exitMs = 160;
  const pending: QuizId[] = [];
  let active = $state<QuizId>();
  let viewportTop = $state(0);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // The phone keyboard can move the visible area below the fixed layout origin.
  $effect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const syncTop = () => { viewportTop = Math.max(0, viewport.offsetTop); };
    syncTop();
    viewport.addEventListener('resize', syncTop);
    viewport.addEventListener('scroll', syncTop);
    return () => {
      viewport.removeEventListener('resize', syncTop);
      viewport.removeEventListener('scroll', syncTop);
    };
  });

  function showNext() {
    active = pending.shift();
    if (!active) {
      timer = undefined;
      return;
    }

    timer = setTimeout(() => {
      active = undefined;
      timer = setTimeout(showNext, reducedMotion.matches ? 0 : exitMs);
    }, visibleMs);
  }

  onMount(() => {
    const unsubscribe = subscribeToQuizGoal(quiz => {
      pending.push(quiz);
      if (timer === undefined) showNext();
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  });
</script>

<div class="layer" style:--visible-top={`${viewportTop}px`} data-testid="quiz-goal-toast" aria-live="polite" aria-atomic="true">
  {#if active}
    {@const quiz = activityQuizzes[active]}
    <div class="toast" in:fly={{ y: reducedMotion.matches ? 0 : -10, duration: reducedMotion.matches ? 0 : 250, easing: quintOut }}
      out:fade={{ duration: reducedMotion.matches ? 0 : exitMs }}>
      <span class="patch" style:background={quiz.color}><img src={quiz.art} alt="" /></span>
      <span class="label">
        <strong>{quiz.label}</strong>
        <small>{dailyGoal} correct today</small>
      </span>
    </div>
  {/if}
</div>

<style>
  .layer {
    position: fixed;
    z-index: 20;
    top: calc(var(--visible-top) + max(.75rem, env(safe-area-inset-top)));
    right: max(.75rem, env(safe-area-inset-right));
    left: max(.75rem, env(safe-area-inset-left));
    display: grid;
    justify-items: center;
    pointer-events: none;
    user-select: none;
  }

  .toast {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: .65rem;
    width: min(15.625rem, 100%);
    padding: .44rem .94rem .44rem .5rem;
    border: 1px solid #c9d2c6;
    border-radius: 1rem;
    background: #fffefa;
    color: #173c33;
    box-shadow: 0 1px 3px #173c3312, 0 6px 16px #173c3315;
    font: .875rem/1.2 system-ui, sans-serif;
  }

  .patch {
    flex: none;
    overflow: hidden;
    border-radius: 50%;
    outline: 1px solid #7762449e;
    outline-offset: -1px;
    box-shadow: 0 1.5px #a693666b;
    transform: rotate(-7deg);
  }

  img {
    display: block;
    width: 2.3125rem;
    height: 2.3125rem;
    object-fit: cover;
  }

  strong, small { display: block; }
  small {
    margin-top: 1px;
    color: #586c62;
    font-size: .75rem;
    font-weight: 550;
  }
</style>
