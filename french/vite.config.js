import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

function offlineAssets(app, configRoot, cachePrefix) {
  return {
    name: app + '-offline-assets',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const publicRoot = resolve(projectRoot, configRoot, 'public');
        const worker = readFileSync(resolve(projectRoot, 'offline-worker.js'), 'utf8');
        const publicFiles = [];
        function collect(directory) {
          for (const entry of readdirSync(directory)) {
            const absolute = resolve(directory, entry);
            if (statSync(absolute).isDirectory()) collect(absolute);
            else publicFiles.push(relative(publicRoot, absolute).split(sep).join('/'));
          }
        }
        collect(publicRoot);
        const base = `/${app}/`;
        if (!bundle['index.html']) throw new Error(`Missing ${base}index.html in the offline build`);
        const files = [...new Set([
          ...Object.keys(bundle),
          ...publicFiles,
        ])].filter(file => file !== 'sw.js' && file !== 'offline-manifest.json')
          .map(file => base + file);
        const digest = createHash('sha256');
        digest.update(worker);
        for (const [name, output] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b))) {
          digest.update(name);
          digest.update(output.type === 'chunk' ? output.code : output.source);
        }
        for (const file of [...publicFiles].sort()) {
          digest.update(file);
          digest.update(readFileSync(resolve(publicRoot, file)));
        }
        const version = digest.digest('hex').slice(0, 16);
        // The browser compares worker bytes before installing a new offline build.
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: `const OFFLINE_RELEASE = ${JSON.stringify({ base, cachePrefix, version })};\n${worker}`,
        });
        this.emitFile({
          type: 'asset',
          fileName: 'offline-manifest.json',
          source: JSON.stringify({ version, files: [...files, base + 'offline-manifest.json'] }),
        });
      },
    },
  };
}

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
  plugins: [
    svelte(),
    ...(mode === 'blogs' ? [] : mode === 'quiz'
      ? [offlineAssets('quiz', 'src/quiz', 'quiz-offline-')]
      : [offlineAssets('french', '.', 'french-vocabulary-')]),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
}));
