import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , site, version] = process.argv;
const buildId = /^[a-f0-9]{7,64}$/;
if (!site || !buildId.test(version ?? '')) {
  throw new Error('Expected a staged site directory and a deployment ID');
}

const offlineApps = Object.fromEntries(['french', 'quiz'].map(app => {
  const manifest = JSON.parse(readFileSync(join(site, app, 'offline-manifest.json'), 'utf8'));
  if (!buildId.test(manifest.version ?? '') || !manifest.files?.includes(`/${app}/index.html`)) {
    throw new Error('Invalid offline build for ' + app);
  }
  return [`/${app}/`, manifest.version];
}));

const homepage = join(site, 'index.html');
const html = readFileSync(homepage, 'utf8').replaceAll('__SITE_VERSION__', version)
  .replace(/href="(\/(?:french|quiz|kanban|kanban\/blogs)\/)"/g, (_match, path) =>
    `href="${path}?v=${offlineApps[path] ?? version}"`);
writeFileSync(homepage, html);
const refresh = join(site, 'refresh.js');
writeFileSync(refresh, readFileSync(refresh, 'utf8').replace("'./deployment-update.js'", `'./deployment-update.js?v=${version}'`));
writeFileSync(join(site, 'version.json'), JSON.stringify({ version, offlineApps }) + '\n');
