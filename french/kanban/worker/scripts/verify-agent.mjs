import { publisher, reader, verifyBlogs } from './verify-blogs.mjs';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

const storage = await mkdtemp(join(tmpdir(), 'kanban-agent-'));
const origin = 'https://stmiller.me';
const boardPath = '/kanban/api/tickets';
const quizProgressPath = '/kanban/api/quiz-progress';
const readyPath = '/kanban/agent-api/ready';
const claimPath = '/kanban/agent-api/claim-next';
const registryPath = '/kanban/api/agent-tokens';
const adminEmail = 'board-owner@example.com';
const workerName = 'kanban-stage-1';
const leaseMs = 24 * 60 * 60 * 1000;

function localRuntime(email) {
  return new Miniflare(convertV4MiniflareOptions({
    name: workerName,
    modules: [
      {
        type: 'ESModule',
        path: resolve('build/agent-test-entry.js'),
        // Miniflare's test-only SQL inspector needs an RPC-capable class.
        contents: `
          import { DurableObject } from 'cloudflare:workers';
          import Worker, { Board as RustBoard } from './index.js';
          export default Worker;
          export class Board extends DurableObject {
            constructor(state, env) {
              super(state, env);
              this.board = new RustBoard(state, env);
            }
            fetch(request) { return this.board.fetch(request); }
          }
        `,
      },
      { type: 'ESModule', path: resolve('build/index.js') },
      { type: 'CompiledWasm', path: resolve('build/index_bg.wasm') },
    ],
    compatibilityDate: '2026-12-11',
    triggers: [{ type: 'scheduled', schedule: '15 * * * *' }],
    durableObjects: { BOARD: { className: 'Board', useSQLite: true } },
    resourcePersistencePath: storage,
    unsafeInspectDurableObjects: true,
    cf: false,
    outboundService: publisher,
    telemetry: { enabled: false },
    bindings: { KANBAN_AGENT_ADMIN_EMAIL: adminEmail },
    ...(email ? { access: { aud: 'local-verification', identity: { email } } } : {}),
  }));
}

let runtime;
async function send(path, { method = 'GET', headers, body, base = origin } = {}) {
  const response = await runtime.dispatchFetch(base + path, { method, headers, body });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.match(response.headers.get('content-type') ?? '', /^application\/json/);
  return { status: response.status, body: await response.json() };
}

async function requireStatus(expected, path, options) {
  const response = await send(path, options);
  assert.equal(response.status, expected, JSON.stringify(response.body));
  return response.body;
}

const authorization = token => ({ Authorization: 'Bearer ' + token });
const ready = token => requireStatus(200, readyPath, { headers: authorization(token) });
const claim = (token, key) => requireStatus(200, claimPath, {
  method: 'POST',
  headers: { ...authorization(token), 'Idempotency-Key': key },
});
const lease = (token, id, expected = 200) => requireStatus(expected, '/kanban/agent-api/tickets/' + id + '/lease', {
  method: 'POST', headers: authorization(token),
});
const status = (token, id, data, expected = 200) => requireStatus(expected, '/kanban/agent-api/tickets/' + id + '/status', {
  method: 'PATCH', headers: { ...authorization(token), 'Content-Type': 'application/json' }, body: JSON.stringify(data),
});
const ownerWrite = (method, data) => ({
  method,
  headers: { Origin: origin, 'Content-Type': 'application/json' },
  body: JSON.stringify(data),
});
const titleOrder = tickets => tickets.map(ticket => ticket.title);
const hash = token => createHash('sha256').update(token).digest('hex');

try {
  runtime = localRuntime(adminEmail);
  await verifyBlogs(requireStatus, ownerWrite);
  const boardNamespace = await runtime.getDurableObjectNamespace('BOARD');
  async function readStorageBytes(objectName) {
    const stub = boardNamespace.get(boardNamespace.idFromName(objectName));
    const response = await stub.fetch('https://board.internal/_internal/storage-usage');
    assert.equal(response.status, 200);
    const measurement = await response.json();
    assert.ok(Number.isSafeInteger(measurement.database_bytes));
    assert.ok(measurement.database_bytes >= 0);
    return measurement.database_bytes;
  }
  const boardStorageBeforeTickets = await readStorageBytes('kanban-board');
  for (const objectName of ['personal-blogs', 'personal-quiz-progress']) {
    await readStorageBytes(objectName);
  }
  const publicStorageProbe = await runtime.dispatchFetch(origin + '/kanban/api/_internal/storage-usage');
  assert.equal(publicStorageProbe.status, 404);

  const tickets = [];
  for (const title of ['Alpha', 'Beta', 'Gamma', 'Delta']) {
    tickets.push(await requireStatus(201, boardPath, ownerWrite('POST', { title, description: 'Local test ticket' })));
  }
  assert.ok((await readStorageBytes('kanban-board')) > boardStorageBeforeTickets);
  const [alpha, , gamma, delta] = tickets;
  await requireStatus(200, boardPath + '/' + gamma.id, ownerWrite('PATCH', { before_id: alpha.id }));

  let sql = await runtime.unsafeGetDurableObjectStorage(workerName, 'Board', { name: 'kanban-board' });
  const migrationVersion = (await sql.exec('SELECT MAX(version) AS version FROM schema_migrations'))[0].version;
  async function issue(agentId, scopes) {
    const credential = await requireStatus(201, registryPath, ownerWrite('POST', { agent_id: agentId, scopes }));
    assert.match(credential.token, /^[0-9a-f]{64}$/);
    assert.equal(credential.token_id, hash(credential.token));
    return credential;
  }

  const scopes = ['tickets:claim', 'tickets:read-ready', 'tickets:renew-claimed', 'tickets:update-claimed'];
  const { token: agentA } = await issue('agent-a', scopes);
  const { token: agentB } = await issue('agent-b', scopes);
  const { token: agentC } = await issue('agent-c', scopes);
  const { token: agentD } = await issue('agent-d', scopes);
  const { token: readOnly } = await issue('reader', ['tickets:read-ready']);
  const revoked = await issue('revoked', scopes);
  const revoke = (tokenId) => requireStatus(200, registryPath + '/' + tokenId + '/revoke', ownerWrite('POST', {}));
  const firstRevoke = await revoke(revoked.token_id);
  assert.ok(firstRevoke.revoked_at);
  assert.deepEqual(await revoke(revoked.token_id), firstRevoke);
  const tokenList = await requireStatus(200, registryPath);
  assert.equal(tokenList.length, 6);
  assert.ok(tokenList.every(token => !('token' in token)), 'Only issuance shows the raw token');
  assert.equal((await requireStatus(403, registryPath, {
    ...ownerWrite('POST', { agent_id: 'forged', scopes }),
    headers: { Origin: 'https://another.example.com', 'Content-Type': 'application/json' },
  })).error, 'same_origin_required');
  assert.equal((await requireStatus(400, registryPath, ownerWrite('POST', {
    agent_id: 'invalid', scopes: ['tickets:all'],
  }))).error, 'invalid_token_request');

  // Exercise the migration with existing ticket and credential rows.
  await sql.exec('DROP INDEX request_idempotency_by_age');
  for (const column of ['pr_url', 'resume_agent_id']) {
    const columns = await sql.exec('PRAGMA table_info(tickets)');
    if (columns.some(entry => entry.name === column)) await sql.exec(`ALTER TABLE tickets DROP COLUMN ${column}`);
  }
  await sql.exec('DELETE FROM schema_migrations WHERE version>=2');
  // Restart the runtime so the migration runs on a fresh Durable Object
  // instance, as it does after a Worker deploy or process restart.
  await runtime.dispose();
  runtime = localRuntime(adminEmail);
  sql = await runtime.unsafeGetDurableObjectStorage(workerName, 'Board', { name: 'kanban-board' });
  assert.deepEqual(titleOrder(await ready(readOnly)), ['Gamma', 'Alpha', 'Beta', 'Delta']);
  assert.equal((await sql.exec('SELECT MAX(version) AS version FROM schema_migrations'))[0].version, migrationVersion);

  assert.equal((await requireStatus(401, readyPath)).error, 'invalid_token');
  assert.equal((await requireStatus(401, readyPath, { headers: authorization(revoked.token) })).error, 'invalid_token');
  assert.equal((await requireStatus(401, readyPath, {
    headers: { 'X-Kanban-Token-Digest': hash(agentA), ...authorization(randomBytes(32).toString('hex')) },
  })).error, 'invalid_token');
  await requireStatus(404, readyPath, { headers: authorization(agentA), base: 'https://staging.example.com' });
  await requireStatus(404, readyPath, { headers: authorization(agentA), base: 'http://stmiller.me' });
  assert.equal((await requireStatus(403, claimPath, {
    method: 'POST', headers: { ...authorization(readOnly), 'Idempotency-Key': 'read-only' },
  })).error, 'insufficient_scope');
  assert.equal((await requireStatus(400, claimPath, {
    method: 'POST', headers: authorization(agentA),
  })).error, 'invalid_idempotency_key');

  const [first, retry] = await Promise.all([claim(agentA, 'same-key'), claim(agentA, 'same-key')]);
  assert.deepEqual(retry, first);
  assert.equal(first.result, 'claimed');
  assert.equal(first.ticket.id, gamma.id);
  assert.equal(first.ticket.claimed_by, 'agent-a');
  assert.equal(first.ticket.claim_expires_at - first.ticket.updated_at, leaseMs);
  assert.equal((await lease(agentB, gamma.id, 409)).error, 'not_claimed');
  assert.equal((await lease(readOnly, gamma.id, 403)).error, 'insufficient_scope');
  assert.equal((await status(agentA, gamma.id, { status: 'done' }, 400)).error, 'invalid_status');
  assert.equal((await status(agentA, gamma.id, { status: 'blocked', title: 'Forbidden edit' }, 400)).error, 'invalid_status');
  assert.equal((await status(agentB, gamma.id, { status: 'review' }, 409)).error, 'not_claimed');
  await sql.exec('UPDATE tickets SET claim_expires_at=? WHERE id=?', Date.now() + 60000, gamma.id);
  const renewed = await lease(agentA, gamma.id);
  assert.equal(renewed.claim_expires_at - renewed.updated_at, leaseMs);

  const pending = await Promise.all([
    claim(agentB, 'same-key'),
    claim(agentC, 'same-key'),
    claim(agentD, 'same-key'),
  ]);
  const newlyClaimed = pending.filter(result => result.result === 'claimed');
  assert.deepEqual(newlyClaimed.map(result => result.ticket.title).sort(), ['Alpha', 'Beta', 'Delta']);
  assert.equal(pending.filter(result => result.result === 'capacity').length, 0);
  assert.deepEqual(titleOrder(await ready(agentA)), []);
  const epsilon = await requireStatus(201, boardPath, ownerWrite('POST', { title: 'Epsilon', description: 'Local test ticket' }));
  const zeta = await requireStatus(201, boardPath, ownerWrite('POST', { title: 'Zeta', description: 'Local test ticket' }));
  const eta = await requireStatus(201, boardPath, ownerWrite('POST', { title: 'Eta', description: 'Local test ticket' }));
  await requireStatus(200, boardPath + '/' + epsilon.id, ownerWrite('PATCH', { status: 'in_progress' }));
  assert.equal((await requireStatus(409, boardPath + '/' + zeta.id, ownerWrite('PATCH', { status: 'in_progress' }))).error, 'capacity');
  assert.equal((await claim(agentB, 'at-capacity')).result, 'capacity');

  const paused = await status(agentA, gamma.id, { status: 'blocked' });
  assert.equal(paused.status, 'blocked');
  assert.equal(paused.claimed_by, 'agent-a');
  assert.ok(paused.claim_expires_at);
  assert.equal(paused.resume_agent_id, undefined);
  const blockedLease = await lease(agentA, gamma.id);
  assert.equal(blockedLease.claimed_by, 'agent-a');
  assert.equal(blockedLease.claim_expires_at - blockedLease.updated_at, leaseMs);
  const ownerAction = (id, action, expected = 200) => requireStatus(expected, boardPath + '/' + id + '/' + action, ownerWrite('POST', {}));
  await requireStatus(200, boardPath + '/' + zeta.id, ownerWrite('PATCH', { status: 'in_progress' }));
  assert.equal((await ownerAction(gamma.id, 'resume', 409)).error, 'capacity');
  await requireStatus(200, boardPath + '/' + zeta.id, ownerWrite('PATCH', { status: 'ready' }));
  const resumed = await ownerAction(gamma.id, 'resume');
  const board = await requireStatus(200, boardPath);
  assert.equal(board.find(ticket => ticket.status === 'in_progress').id, gamma.id);
  assert.equal(resumed.claimed_by, 'agent-a');
  assert.equal(resumed.resume_agent_id, undefined);
  assert.equal(resumed.claim_expires_at, blockedLease.claim_expires_at);

  const replacement = await issue('agent-a', scopes);
  await revoke(hash(agentA));
  assert.equal((await lease(agentA, gamma.id, 401)).error, 'invalid_token');
  assert.equal((await lease(replacement.token, gamma.id)).claimed_by, 'agent-a');

  const released = await ownerAction(gamma.id, 'release');
  assert.equal(released.status, 'ready');
  assert.equal(released.claimed_by, null);
  assert.deepEqual(await ownerAction(gamma.id, 'release'), released);
  assert.deepEqual(titleOrder(await ready(replacement.token)), ['Eta', 'Zeta', 'Gamma']);

  const claimantById = new Map([[ 'agent-b', agentB ], [ 'agent-c', agentC ], [ 'agent-d', agentD ]]);
  const expiredTicket = newlyClaimed[0].ticket;
  await sql.exec('UPDATE tickets SET claim_expires_at=? WHERE id=?', Date.now(), expiredTicket.id);
  assert.equal((await lease(claimantById.get(expiredTicket.claimed_by), expiredTicket.id, 409)).error, 'not_claimed');
  const afterExpiry = await ready(replacement.token);
  assert.deepEqual(titleOrder(afterExpiry), ['Eta', 'Zeta', 'Gamma', expiredTicket.title]);
  assert.equal(afterExpiry.at(-1).claim_expires_at, null);

  const picked = await claim(replacement.token, 'review-flow');
  assert.equal(picked.ticket.id, eta.id);
  const review = await status(replacement.token, eta.id, { status: 'review' });
  assert.equal(review.status, 'review');
  assert.equal(review.claimed_by, 'agent-a');
  assert.equal((await lease(replacement.token, eta.id)).claimed_by, 'agent-a');
  const reopened = await requireStatus(200, boardPath + '/' + eta.id, ownerWrite('PATCH', { status: 'in_progress' }));
  assert.equal(reopened.claimed_by, 'agent-a');
  await status(replacement.token, eta.id, { status: 'review' });
  const done = await requireStatus(200, boardPath + '/' + eta.id, ownerWrite('PATCH', { status: 'done' }));
  assert.equal(done.status, 'done');
  assert.equal(done.claimed_by, null);

  for (const id of [gamma.id, expiredTicket.id, zeta.id]) {
    await requireStatus(200, boardPath + '/' + id, ownerWrite('PATCH', { status: 'review' }));
  }
  assert.deepEqual(await claim(replacement.token, 'empty'), { result: 'empty' });
  await requireStatus(201, boardPath, ownerWrite('POST', { title: 'Epsilon', description: 'Local test ticket' }));
  assert.deepEqual(await claim(replacement.token, 'empty'), { result: 'empty' });
  assert.deepEqual(titleOrder(await ready(replacement.token)), ['Epsilon']);

  const retired = await claim(replacement.token, 'retired-agent');
  await status(replacement.token, retired.ticket.id, { status: 'blocked' });
  await revoke(replacement.token_id);
  assert.equal((await ownerAction(retired.ticket.id, 'resume', 409)).error, 'agent_unavailable');
  await ownerAction(retired.ticket.id, 'release');

  await requireStatus(401, claimPath, {
    method: 'POST', headers: { ...authorization(agentA), 'Idempotency-Key': 'same-key' },
  });

  const quizChange = {
    id: 'test-credit-1', kind: 'credit', at: Date.now(), date: '2026-12-23',
    quiz: 'maori', source: 'direct',
  };
  const quizWrite = () => requireStatus(200, quizProgressPath, ownerWrite('POST', { version: 1, changes: [quizChange] }));
  assert.deepEqual(await quizWrite(), { accepted: ['test-credit-1'] });
  assert.deepEqual(await quizWrite(), { accepted: ['test-credit-1'] });
  const quizPage = await requireStatus(200, quizProgressPath + '?after=0');
  assert.equal(quizPage.version, 1);
  assert.equal(quizPage.rows.filter(row => row.change.id === quizChange.id).length, 1);
  assert.equal(quizPage.rows.find(row => row.change.id === quizChange.id).change.quiz, 'maori');
  const importedChanges = Array.from({ length: 101 }, (_, index) => ({
    ...quizChange, id: `import-${index}`, at: Date.now() + index, source: 'random',
    quiz: index === 0 ? 'periodic-table' : quizChange.quiz,
  }));
  for (let index = 0; index < importedChanges.length; index += 50) {
    const changes = importedChanges.slice(index, index + 50);
    await requireStatus(200, quizProgressPath, ownerWrite('POST', { version: 1, changes }));
  }
  const firstImportPage = await requireStatus(200, quizProgressPath + '?after=1');
  assert.equal(firstImportPage.rows.length, 100);
  assert.equal(firstImportPage.rows[0].change.quiz, 'periodic-table');
  assert.equal(firstImportPage.more, true);
  const secondImportPage = await requireStatus(200, quizProgressPath + `?after=${firstImportPage.rows.at(-1).seq}`);
  assert.equal(secondImportPage.rows.length, 1);
  assert.equal(secondImportPage.more, false);
  const importedRetry = importedChanges.slice(50, 100);
  await requireStatus(200, quizProgressPath, ownerWrite('POST', { version: 1, changes: importedRetry }));
  const afterRetry = await requireStatus(200, quizProgressPath + '?after=1');
  assert.equal(afterRetry.rows.length, 100);
  assert.equal((await requireStatus(400, quizProgressPath, ownerWrite('POST', {
    version: 1, changes: [{ ...quizChange, id: 'invalid-credit', source: 'other' }],
  }))).error, 'invalid_change');
  assert.equal((await requireStatus(400, quizProgressPath, ownerWrite('POST', {
    version: 1, changes: [{ id: 'oversized-change', kind: 'answer', at: Date.now(), questionId: 'x'.repeat(2500), correct: true, practice: false }],
  }))).error, 'invalid_change');
  assert.equal((await requireStatus(409, quizProgressPath, ownerWrite('POST', {
    version: 1, changes: [{ ...quizChange, quiz: 'world-flags' }],
  }))).error, 'change_conflict');
  assert.equal((await requireStatus(400, quizProgressPath + '?after=-1')).error, 'invalid_cursor');
  assert.equal((await requireStatus(400, quizProgressPath + '?after=9223372036854775808')).error, 'invalid_cursor');
  assert.equal((await requireStatus(413, quizProgressPath, ownerWrite('POST', {
    version: 1, changes: [{ ...quizChange, pad: 'x'.repeat(70_000) }],
  }))).error, 'body_too_large');
  const currentCursor = secondImportPage.rows.at(-1).seq;
  assert.deepEqual(await requireStatus(200, quizProgressPath + `?after=${currentCursor}`), {
    version: 1, rows: [], more: false,
  });
  assert.deepEqual(await requireStatus(200, quizProgressPath + `?after=${currentCursor + 1}`), {
    version: 1, rows: [], more: false, reset: true,
  });

  await runtime.dispose();
  runtime = localRuntime('board-member@example.com');
  await requireStatus(403, reader);
  assert.equal((await requireStatus(403, quizProgressPath + '?after=0')).error, 'owner_required');
  assert.equal((await requireStatus(403, registryPath, { headers: { 'Cf-Access-Authenticated-User-Email': adminEmail } })).error, 'agent_admin_required');
  assert.equal((await requireStatus(403, registryPath, ownerWrite('POST', { agent_id: 'member', scopes }))).error, 'agent_admin_required');
  assert.equal((await ownerAction(gamma.id, 'resume', 403)).error, 'agent_admin_required');
  await runtime.dispose();
  runtime = localRuntime();
  await requireStatus(403, reader);
  assert.deepEqual(titleOrder(await ready(agentB)), ['Epsilon']);
  assert.equal((await requireStatus(403, boardPath, { headers: authorization(agentB) })).error, 'sign_in_required');
  assert.equal((await requireStatus(403, boardPath + '/' + gamma.id + '/resume', {
    ...ownerWrite('POST', {}), headers: { Origin: origin, ...authorization(agentB) },
  })).error, 'sign_in_required');
  assert.equal((await requireStatus(403, quizProgressPath + '?after=0', { headers: authorization(agentB) })).error, 'sign_in_required');
  console.log('PASS: Kanban lifecycle and authenticated quiz progress append, retry, validation, conflict handling, and paging.');
} finally {
  await runtime?.dispose();
  await rm(storage, { force: true, recursive: true });
}
