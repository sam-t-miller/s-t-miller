import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig(({ mode }) => ({
  ...(mode === 'quiz'
    ? { root: 'src/quiz', base: '/quiz/' }
    : { base: '/french/' }),
  plugins: [svelte()],
  test: {
    include: ['src/**/*.test.ts'],
  },
}));
