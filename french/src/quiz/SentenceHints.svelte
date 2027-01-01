<script lang="ts" module>
  /** Adjacent words can share one segment. Separate segments can share a group. */
  export type HintSegment = readonly [text: string, meaning: string, group?: string];
</script>

<script lang="ts">
  let { segments, lang, punctuation = '', answerInput }: {
    segments: readonly HintSegment[];
    lang: string;
    punctuation?: string;
    answerInput?: HTMLInputElement;
  } = $props();

  const colours = ['#b8452b', '#2474bc', '#50862b', '#8650ae', '#a36513', '#168173', '#ae497a'];
  let selected = $state<number>();
  let root: HTMLSpanElement;
  let hint = $state<HTMLSpanElement>();
  const buttons: HTMLButtonElement[] = [];
  let groupKeys = $derived(segments.map(([, , group], index) => group ?? index));

  function colour(index: number) {
    return colours[[...new Set(groupKeys)].indexOf(groupKeys[index]) % colours.length];
  }

  $effect(() => {
    const definition = hint;
    const anchor = selected === undefined ? undefined : buttons[selected];
    if (!definition || !anchor) return;

    function place() {
      if (!definition || !anchor) return;
      const center = anchor.offsetLeft + anchor.offsetWidth / 2;
      const maxLeft = Math.max(0, root.clientWidth - definition.offsetWidth);
      definition.style.left = `${Math.min(Math.max(0, center - definition.offsetWidth / 2), maxLeft)}px`;
      definition.style.top = `${anchor.offsetTop + anchor.offsetHeight + 2}px`;
    }

    place();
    const observer = new ResizeObserver(place);
    observer.observe(root);
    observer.observe(definition);
    return () => observer.disconnect();
  });
</script>

<svelte:window onkeydown={(event) => {
  if (event.key === 'Escape') selected = undefined;
}} />

<span class="sentence" bind:this={root} {lang}>
  {#each segments as [text], index (index)}
    <span class="segment" style:--hint-colour={colour(index)}>
      <button
        type="button"
        bind:this={buttons[index]}
        aria-pressed={selected !== undefined && groupKeys[index] === groupKeys[selected]}
        onpointerdown={(event) => {
          if (answerInput && document.activeElement === answerInput) event.preventDefault();
        }}
        onclick={() => selected = selected === index ? undefined : index}
      ><span class="words">{text}</span></button>{#if index === segments.length - 1}{punctuation}{/if}
    </span>{#if index < segments.length - 1}{' '}{/if}
  {/each}
  <span class="announcement" aria-live="polite" lang="en">
    {#if selected !== undefined}
      <span class="definition" bind:this={hint} style:--hint-colour={colour(selected)}>{segments[selected][1]}</span>
    {/if}
  </span>
</span>

<style>
  .sentence {
    position: relative;
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 1.35rem .18em;
    padding-bottom: 1.35rem;
    font-size: min(1em, 2.1rem);
    line-height: 1.22;
  }
  .segment {
    display: inline-flex;
    align-items: baseline;
    min-width: 0;
    max-width: 100%;
  }
  button {
    min-width: 0;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-align: start;
    cursor: pointer;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }
  button:focus-visible {
    outline-offset: 3px;
  }
  .words {
    border-radius: .15em;
    text-decoration: underline dotted color-mix(in srgb, var(--hint-colour) 50%, transparent);
    text-decoration-thickness: 1.5px;
    text-underline-offset: .19em;
    overflow-wrap: anywhere;
  }
  button[aria-pressed="true"] .words {
    background: color-mix(in srgb, var(--hint-colour) 13%, transparent);
    text-decoration-color: var(--hint-colour);
  }
  .announcement {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .definition {
    position: absolute;
    z-index: 1;
    width: max-content;
    max-width: 100%;
    font: 600 .875rem/1.2 system-ui, sans-serif;
    letter-spacing: normal;
    color: color-mix(in srgb, var(--hint-colour) 52%, currentColor);
  }
</style>
