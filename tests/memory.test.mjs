import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { authorize } from '../.test-build/index.js';
import { PROJECT_MEMORY, memoryStatus } from '../.test-build/project-memory.js';

test('project memory survives fresh module loads and cannot be changed in process', async () => {
  const fresh = await import('../.test-build/project-memory.js?fresh');
  assert.deepEqual(fresh.PROJECT_MEMORY, PROJECT_MEMORY);
  assert.throws(() => PROJECT_MEMORY.rules.push('unexpected'), TypeError);
  assert.throws(() => { PROJECT_MEMORY.caseMemory.enabled = true; }, TypeError);
});

test('memory reports the actual limits of persistence', () => {
  const status = memoryStatus();
  assert.equal(status.projectRules.enabled, true);
  assert.equal(status.caseMemory.enabled, false);
  assert.equal(status.conversationHistory.enabled, false);
  assert.equal(status.caseMemory.canonicalStore, 'GOOGLE_DRIVE');
});

for (const path of ['/', '/api/health', '/api/memory', '/api/cases']) {
  test(`anonymous access to ${path} fails closed`, async () => {
    const response = await worker.fetch(new Request(`https://example.test${path}`), {});
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal((await response.json()).error, 'UNAUTHORIZED');
  });
}

test('forged identity headers and malformed tokens cannot grant memory access', async () => {
  const request = new Request('https://example.test/api/memory', {headers:{
    'cf-access-authenticated-user-email':'aldofloresp@gmail.com',
    'cf-access-jwt-assertion':'not-a-signed-token',
  }});
  assert.equal(await authorize(request, {
    ACCESS_TEAM_DOMAIN:'example.cloudflareaccess.com', ACCESS_AUD:'test-audience',
  }), false);
});

test('liveness exposes no memory or case data', async () => {
  const response = await worker.fetch(new Request('https://example.test/healthz'), {});
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {ok:true});
});
