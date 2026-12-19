import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ mode }) => ({
  ...(mode === 'quiz'
    ? {
        root: 'src/quiz',
        base: '/quiz/',
        build: {
          rollupOptions: {
            input: {
              index: resolve(projectRoot, 'src/quiz/index.html'),
              history: resolve(projectRoot, 'src/quiz/history.html'),
              timeline: resolve(projectRoot, 'src/quiz/timeline.html'),
              countries: resolve(projectRoot, 'src/quiz/countries.html'),
              population: resolve(projectRoot, 'src/quiz/population.html'),
              maori: resolve(projectRoot, 'src/quiz/maori.html'),
            },
          },
        },
      }
    : mode === 'blogs'
      ? { root: 'src/blogs', base: '/kanban/blogs/' }
      : { base: '/french/' }),
  plugins: [svelte()],
  test: {
    include: ['src/**/*.test.ts'],
  },
}));
