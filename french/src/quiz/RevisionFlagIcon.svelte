<script lang="ts">
  let { filled = false }: { filled?: boolean } = $props();
</script>

<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M5 21c.4-5.5-.2-11.5.2-17" />
  <path d="M5.2 4.6c5.2-3.9 9 3.1 14.7-.1l-.4 9.2c-5.3 3.4-9.2-3.5-14.4.1Z"
    fill={filled ? 'var(--revision-flag-fill, #bd624d)' : 'none'} />
</svg>
