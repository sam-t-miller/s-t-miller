<script lang="ts">
  import QuizBottomSheet from './QuizBottomSheet.svelte';
  import RevisionFlagIcon from './RevisionFlagIcon.svelte';

  let { title, art, savedCount, canFlag = true, animate, onChoose, onClose }: {
    title: string;
    art?: string;
    savedCount: number;
    canFlag?: boolean;
    animate: boolean;
    onChoose: (practice: boolean) => void;
    onClose: () => void;
  } = $props();

  function choose(practice: boolean, close: () => void) {
    close();
    onChoose(practice);
  }
</script>

<QuizBottomSheet {title} {art} {animate} compact={!canFlag} {onClose}
  label={canFlag ? 'Choose quiz mode' : `${title} information`} closeLabel="Close quiz options">
  {#snippet children(close)}
    {#if canFlag}
      <div class="choices">
        <button class="choice" type="button" onclick={() => choose(false, close)}>
          <svg width="21" height="21" viewBox="0 0 24 24" fill="#d0e0cd" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">
            <path d="M7 4.8c0-.7.7-1.1 1.3-.7l11 7.2c.5.3.5 1.1 0 1.4l-11 7.2c-.6.4-1.3 0-1.3-.7Z" />
          </svg>
          <span>Start quiz</span>
        </button>
        <button class="choice practice" type="button" disabled={!savedCount} onclick={() => choose(true, close)}>
          <RevisionFlagIcon filled />
          <span>Practise flagged</span>
          <small>{savedCount === 0 ? 'No saved questions' : savedCount === 1 ? '1 saved' : `${savedCount} saved`}</small>
        </button>
      </div>
    {:else}
      <p class="unsupported-message">Questions in this quiz can’t be flagged for practice.</p>
    {/if}
  {/snippet}
</QuizBottomSheet>

<style>
  .unsupported-message {
    margin: .1rem .1rem 0;
    padding-top: .6rem;
    border-top: 1px solid #e1d7c5;
    color: #536c60;
    font-size: .95rem;
    line-height: 1.4;
  }
  button {
    appearance: none;
    -webkit-tap-highlight-color: transparent;
    border: 0;
    border-radius: .45rem;
    background: transparent;
    color: inherit;
    padding: 0;
    font: inherit;
    cursor: pointer;
  }
  button:focus-visible { outline: 2px solid #27776b; outline-offset: 1px; }
  .choices { border-top: 1px solid #e1d7c5; }
  .choice {
    display: flex;
    align-items: center;
    gap: .65rem;
    width: 100%;
    min-height: 3.25rem;
    text-align: start;
    padding: .35rem .35rem .35rem .25rem;
    font-weight: 650;
  }
  .choice + .choice { border-top: 1px dashed #dcd1be; }
  .practice > :global(svg) { color: #773b2d; flex: none; }
  .choice small {
    margin-inline-start: auto;
    color: #795044;
    text-align: end;
    font-size: .78rem;
    font-weight: 500;
  }
  .choice:disabled { opacity: .6; cursor: default; }
  @media (hover: hover) and (pointer: fine) {
    button:enabled:hover { background: #efe9dc; }
  }
</style>
