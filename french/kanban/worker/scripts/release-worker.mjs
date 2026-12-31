import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const workerDir = fileURLToPath(new URL('..', import.meta.url));
const wrangler = join(workerDir, 'node_modules/wrangler/bin/wrangler.js');
const config = ['--config', 'build/wrangler.release.json'];

export function uploadedVersion(output) {
  const uploads = output.trim().split('\n').map(line => JSON.parse(line))
    .filter(record => record.type === 'version-upload');
  const version = uploads.length === 1 ? uploads[0].version_id : undefined;
  if (typeof version !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(version)) {
    throw new Error('Wrangler did not report one uploaded Worker version.');
  }
  return version;
}

export function isActiveVersion(deployment, expected) {
  const versions = deployment.versions;
  return Array.isArray(versions) && versions.length === 1 &&
    versions[0].version_id === expected && versions[0].percentage === 100;
}

export async function syncCronTriggers({ accountId, token, scriptName, crons, fetchImpl = fetch }) {
  if (!/^[a-f0-9]{32}$/i.test(accountId) || typeof token !== 'string' || !token ||
      typeof scriptName !== 'string' || !scriptName || !Array.isArray(crons) ||
      crons.some(cron => typeof cron !== 'string')) {
    throw new Error('Worker Cron Trigger configuration is incomplete.');
  }
  const response = await fetchImpl(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/scripts/${encodeURIComponent(scriptName)}/schedules`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(crons.map(cron => ({ cron }))),
    },
  );
  const result = await response.json();
  const actual = result?.result?.schedules?.map(schedule => schedule.cron);
  if (!response.ok || result?.success !== true ||
      !Array.isArray(actual) || actual.length !== crons.length ||
      crons.some(cron => !actual.includes(cron))) {
    throw new Error('Cloudflare did not confirm the Worker Cron Triggers.');
  }
}

function runWrangler(args, { capture = false, env = process.env } = {}) {
  return execFileSync(process.execPath, [wrangler, ...args, ...config], {
    cwd: workerDir,
    env,
    encoding: 'utf8',
    stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'],
  });
}

async function release() {
  const commit = process.env.GITHUB_SHA;
  if (!commit || !/^[0-9a-f]{40}$/.test(commit)) {
    throw new Error('A full GitHub commit SHA is required for the Worker release.');
  }
  if (!process.env.CLOUDFLARE_API_TOKEN) {
    throw new Error('Set KANBAN_WORKER_DEPLOY_TOKEN in the github-pages environment before publishing.');
  }

  const outputDir = mkdtempSync(join(tmpdir(), 'kanban-worker-release-'));
  const output = join(outputDir, 'wrangler.jsonl');
  try {
    const releaseConfig = JSON.parse(readFileSync(join(workerDir, 'build/wrangler.release.json'), 'utf8'));
    runWrangler(['versions', 'upload', '--no-bundle', '--keep-vars', '--tag', commit], {
      env: { ...process.env, WRANGLER_OUTPUT_FILE_PATH: output },
    });
    const version = uploadedVersion(readFileSync(output, 'utf8'));
    runWrangler(['versions', 'deploy', version + '@100%', '--yes']);

    for (let attempt = 0; attempt < 6; attempt += 1) {
      if (attempt > 0) await setTimeout(5000);
      const deployment = JSON.parse(runWrangler(['deployments', 'status', '--json'], { capture: true }));
      if (isActiveVersion(deployment, version)) {
        await syncCronTriggers({
          accountId: releaseConfig.account_id,
          token: process.env.CLOUDFLARE_API_TOKEN,
          scriptName: releaseConfig.name,
          crons: releaseConfig.triggers?.crons ?? [],
        });
        console.log('Verified Worker version ' + version + ' for commit ' + commit);
        return;
      }
    }
    throw new Error('The uploaded Worker version is not serving all traffic. Pages publication is blocked.');
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await release();
}
