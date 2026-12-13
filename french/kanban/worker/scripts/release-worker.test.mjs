import assert from 'node:assert/strict';
import test from 'node:test';

import { isActiveVersion, uploadedVersion } from './release-worker.mjs';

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
