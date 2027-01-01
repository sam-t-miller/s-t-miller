<script lang="ts">
  import QuizBottomSheet from '../QuizBottomSheet.svelte';
  import type { TimelineEvent } from './timeline';
  import { fetchTimelineArticle, timelineArticleSearch } from './timeline-article';

  let { event, onClose }: { event: TimelineEvent; onClose: () => void } = $props();
  let article = $state<Awaited<ReturnType<typeof fetchTimelineArticle>>>();
  let failed = $state(false);

  $effect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12_000);
    let closed = false;
    fetchTimelineArticle(event, controller.signal).then(result => {
      if (!closed) article = result;
    }).catch(() => {
      if (!closed) failed = true;
    }).finally(() => window.clearTimeout(timeout));

    return () => {
      closed = true;
      window.clearTimeout(timeout);
      controller.abort();
    };
  });
</script>

<QuizBottomSheet title={event.title} animate compact {onClose} closeLabel="Close event details">
  <div class="article">
    {#if article}
      <p class="excerpt">{article.excerpt}</p>
      <p class="source">
        Wikipedia excerpt · <a href={article.url} target="_blank" rel="noopener">{article.title}</a> ·
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>
      </p>
    {:else}
      <p role="status">
        {failed ? 'Couldn’t load the event details.' : article === null ? 'No article found for this headline.' : 'Loading from Wikipedia…'}
      </p>
      {#if failed || article === null}
        <p class="source">
          <a href={timelineArticleSearch(event)} target="_blank" rel="noopener">Search Wikipedia</a>
        </p>
      {/if}
    {/if}
  </div>
</QuizBottomSheet>

<style>
  .article { padding: .65rem .1rem 0; border-top: 1px solid #e1d7c5; line-height: 1.5; }
  p { margin: 0; }
  .excerpt { white-space: pre-line; overflow-wrap: anywhere; }
  .source { margin-top: .65rem; color: #536c60; font-size: .85rem; }
  a { color: #245e50; text-underline-offset: .15em; }
</style>
