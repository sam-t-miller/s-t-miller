import assert from 'node:assert/strict';
import test from 'node:test';

import { isActiveVersion, syncCronTriggers, uploadedVersion } from './release-worker.mjs';

const version = 'acf0675b-48c6-4ee7-8fc9-ca7b3aa1742c';
const upload = JSON.stringify({ type: 'version-upload', version_id: version });

test('reads the Worker version from Wrangler structured output', () => {
  assert.equal(uploadedVersion(JSON.stringify({ type: 'deploy', version_id: 'unrelated' }) + '\n' + upload), version);
  assert.throws(() => uploadedVersion(upload + '\n' + upload), /one uploaded Worker version/);
  assert.throws(() => uploadedVersion(JSON.stringify({ type: 'version-upload' })), /one uploaded Worker version/);
});

test('the published Worker must match the upload at full traffic', () => {
  assert.equal(isActiveVersion({ versions: [{ version_id: version, percentage: 100 }] }, version), true);
  assert.equal(isActiveVersion({ versions: [{ version_id: 'old', percentage: 100 }] }, version), false);
  assert.equal(isActiveVersion({ versions: [
    { version_id: version, percentage: 50 },
    { version_id: 'old', percentage: 50 },
  ] }, version), false);
  assert.equal(isActiveVersion({}, version), false);
});

test('syncs only the Worker Cron schedule after deployment', async () => {
  let request;
  await syncCronTriggers({
    accountId: 'a'.repeat(32),
    token: 'private-test-token',
    scriptName: 'kanban-stage-1',
    crons: ['15 * * * *'],
    fetchImpl: async (url, init) => {
      request = { url, init };
      return Response.json({ success: true, result: { schedules: [{ cron: '15 * * * *' }] } });
    },
  });
  assert.equal(request.url, `https://api.cloudflare.com/client/v4/accounts/${'a'.repeat(32)}/workers/scripts/kanban-stage-1/schedules`);
  assert.equal(request.init.method, 'PUT');
  assert.equal(request.init.headers.Authorization, 'Bearer private-test-token');
  assert.deepEqual(JSON.parse(request.init.body), [{ cron: '15 * * * *' }]);
});

test('fails closed when Cloudflare does not confirm the Cron schedule', async () => {
  await assert.rejects(syncCronTriggers({
    accountId: 'a'.repeat(32),
    token: 'private-test-token',
    scriptName: 'kanban-stage-1',
    crons: ['15 * * * *'],
    fetchImpl: async () => Response.json({ success: false, errors: [{ message: 'private details' }] }, { status: 403 }),
  }), error => {
    assert.match(error.message, /did not confirm/);
    assert.equal(error.message.includes('private details'), false);
    assert.equal(error.message.includes('private-test-token'), false);
    return true;
  });
});
