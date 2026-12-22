import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

function quizOfflineAssets() {
  return {
    name: 'quiz-offline-assets',
    generateBundle(_options, bundle) {
      const publicRoot = resolve(projectRoot, 'src/quiz/public');
      const worker = readFileSync(resolve(projectRoot, 'src/quiz/offline-worker.js'), 'utf8');
      const publicFiles = [];
      function collect(directory) {
        for (const entry of readdirSync(directory)) {
          const absolute = resolve(directory, entry);
          if (statSync(absolute).isDirectory()) collect(absolute);
          else publicFiles.push(relative(publicRoot, absolute).split(sep).join('/'));
        }
      }
      collect(publicRoot);
      const files = [...new Set([
        ...Object.keys(bundle),
        ...publicFiles,
      ])].filter(file => file !== 'sw.js' && file !== 'offline-manifest.json')
        .map(file => `/quiz/${file}`);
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
      // The browser compares worker bytes before installing an updated offline shell.
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `// Quiz release ${version}\n${worker}` });
      this.emitFile({
        type: 'asset',
        fileName: 'offline-manifest.json',
        source: JSON.stringify({ version, files: [...files, '/quiz/offline-manifest.json'] }),
      });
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
  plugins: [svelte(), ...((mode === 'quiz') ? [quizOfflineAssets()] : [])],
  test: {
    include: ['src/**/*.test.ts'],
  },
}));
