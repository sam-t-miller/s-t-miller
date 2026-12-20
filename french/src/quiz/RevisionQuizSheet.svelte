<script lang="ts">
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

  let dialog = $state<HTMLDialogElement>();
  $effect(() => {
    dialog?.showModal();
  });

  function dismiss() {
    dialog?.close();
    onClose();
  }

  function choose(practice: boolean) {
    dialog?.close();
    onChoose(practice);
  }
</script>

<dialog bind:this={dialog} class:animate class:informational={!canFlag} aria-label={canFlag ? 'Choose quiz mode' : `${title} information`}
  oncancel={event => {
    event.preventDefault();
    dismiss();
  }}
  onpointerdown={event => {
    if (dialog && event.target === dialog) {
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) dismiss();
    }
  }}
  oncontextmenu={event => event.preventDefault()}>
  <div class="sheet-heading">
    {#if art}<img src={art} alt="" draggable="false" />{/if}
    <h2>{title}</h2>
    <button class="close" type="button" aria-label="Close quiz options" onclick={dismiss}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
        <path d="m6 6 12 12M18 6 6 18" />
      </svg>
    </button>
  </div>
  {#if canFlag}
    <div class="choices">
    <button class="choice" type="button" onclick={() => choose(false)}>
      <svg width="21" height="21" viewBox="0 0 24 24" fill="#d0e0cd" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">
        <path d="M7 4.8c0-.7.7-1.1 1.3-.7l11 7.2c.5.3.5 1.1 0 1.4l-11 7.2c-.6.4-1.3 0-1.3-.7Z" />
      </svg>
      <span>Start quiz</span>
    </button>
    <button class="choice practice" type="button" disabled={!savedCount} onclick={() => choose(true)}>
      <RevisionFlagIcon filled />
      <span>Practise flagged</span>
      <small>{savedCount === 0 ? 'No saved questions' : savedCount === 1 ? '1 saved' : `${savedCount} saved`}</small>
    </button>
    </div>
  {:else}
    <p class="unsupported-message">Questions in this quiz can’t be flagged for practice.</p>
  {/if}
</dialog>

<style>
  dialog {
    position: fixed;
    inset: auto 0 max(.65rem, env(safe-area-inset-bottom)) 0;
    box-sizing: border-box;
    width: min(100% - 1.5rem, 26rem);
    max-height: calc(100% - 1.5rem);
    padding: .85rem .9rem .55rem;
    margin: 0 auto;
    border: 1px solid #d5c8b3;
    border-radius: 1.15rem;
    background: #fcf9ef;
    box-shadow: 0 2px 0 #d8c8af, 0 12px 30px #332b221f;
    color: #173c33;
    overscroll-behavior: contain;
  }
  dialog::backdrop { background: transparent; }
  .sheet-heading {
    display: flex;
    align-items: center;
    gap: .65rem;
    padding: 0 .1rem .55rem;
  }
  dialog.informational { padding-block: .7rem .8rem; }
  .informational .sheet-heading { padding-bottom: .3rem; }
  .unsupported-message {
    margin: .1rem .1rem 0;
    padding-top: .6rem;
    border-top: 1px solid #e1d7c5;
    color: #536c60;
    font-size: .95rem;
    line-height: 1.4;
  }
  .sheet-heading img {
    display: block;
    width: 2.45rem;
    height: 2.45rem;
    border-radius: .65rem;
    background: #f2e7d4;
  }
  h2 {
    flex: 1;
    margin: 0;
    font: 500 1.52rem/1.15 Georgia, serif;
    letter-spacing: -.035em;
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
  .close {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    margin-inline-end: -.35rem;
    color: #536c60;
  }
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
  @media (prefers-reduced-motion: no-preference) {
    .animate { animation: rise 180ms cubic-bezier(.23, 1, .32, 1); }
    @keyframes rise {
      from { opacity: 0; transform: translateY(.55rem); }
      to { opacity: 1; transform: translateY(0); }
    }
  }
</style>
