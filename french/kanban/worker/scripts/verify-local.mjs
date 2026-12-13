import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

const storage = await mkdtemp(join(tmpdir(), 'kanban-stage1-'));
const base = 'https://staging.example.com';
const options = (authenticated) => convertV4MiniflareOptions({
  name: 'kanban-stage-1',
  modules: [
    { type: 'ESModule', path: resolve('build/index.js') },
    { type: 'CompiledWasm', path: resolve('build/index_bg.wasm') },
  ],
  compatibilityDate: '2026-12-11',
  durableObjects: { BOARD: { className: 'BoardProbe', useSQLite: true } },
  resourcePersistencePath: storage,
  cf: false,
  telemetry: { enabled: false },
  // Local-only runtime simulation, never included in the deployed Worker config.
  ...(authenticated ? { access: { aud: 'local-verification' } } : {}),
});

let runtime;
try {
  runtime = new Miniflare(options(false));
  for (const path of ['/', '/probe']) {
    const response = await runtime.dispatchFetch(base + path, {
      headers: {
        'Cf-Access-Jwt-Assertion': 'forged',
        Cookie: 'CF_Authorization=forged',
        Authorization: 'Bearer forged',
      },
    });
    assert.equal(response.status, 403, 'Headers must not forge Access context');
  }
  await runtime.dispose();
  runtime = new Miniflare(options(true));
  const read = async () => {
    const response = await runtime.dispatchFetch(base + '/probe');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return (await response.json()).value;
  };
  assert.equal(await read(), 0);
  const page = await runtime.dispatchFetch(base + '/');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Save a test change/);
  for (const headers of [{}, { Origin: 'https://another.example.com' }]) {
    const response = await runtime.dispatchFetch(base + '/probe', { method: 'POST', headers });
    assert.equal(response.status, 403, 'Reject missing or different Origin');
  }
  assert.equal(await read(), 0, 'Rejected writes must not change storage');
  const increment = async () => {
    const response = await runtime.dispatchFetch(base + '/probe', {
      method: 'POST', headers: { Origin: base }, redirect: 'manual',
    });
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('location'), '/');
  };
  await increment();
  assert.equal(await read(), 1);
  await Promise.all([increment(), increment(), increment()]);
  assert.equal(await read(), 4, 'Concurrent increments must be atomic');
  await runtime.dispose();
  runtime = new Miniflare(options(true));
  assert.equal(await read(), 4, 'SQLite must persist across runtime restart');
  console.log('PASS: Access context, spoofed headers, same-origin writes, browser page, atomic increments, and persistence across restart.');
} finally {
  await runtime?.dispose();
  await rm(storage, { recursive: true, force: true });
}
