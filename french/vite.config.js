import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

const sha256 = content => createHash('sha256').update(content).digest('hex');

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
        const contents = new Map(publicFiles.map(file => [file, readFileSync(resolve(publicRoot, file))]));
        for (const [file, output] of Object.entries(bundle)) {
          contents.set(file, output.type === 'chunk' ? output.code : output.source);
        }
        contents.delete('sw.js');
        contents.delete('offline-manifest.json');

        // Derive the release from the unstamped output before adding the ID to the HTML.
        const files = [...contents.keys()].sort();
        const version = sha256(JSON.stringify([base, worker, files.map(file => [file, sha256(contents.get(file))])])).slice(0, 16);
        for (const output of Object.values(bundle)) {
          if (output.type !== 'asset' || !output.fileName.endsWith('.html')) continue;
          output.source = String(output.source).replace(/<html\b/, `<html data-offline-version="${version}"`);
          contents.set(output.fileName, output.source);
        }

        const integrity = Object.fromEntries(files.map(file => [base + file, sha256(contents.get(file))]));
        const manifest = JSON.stringify({ version, files: Object.keys(integrity), integrity });
        // The stable worker URL changes bytes whenever the verified release changes.
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: `const OFFLINE_RELEASE = ${JSON.stringify({ base, cachePrefix, version, manifestDigest: sha256(manifest) })};\n${worker}`,
        });
        this.emitFile({ type: 'asset', fileName: 'offline-manifest.json', source: manifest });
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
