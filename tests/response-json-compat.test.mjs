import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureResponseJson } from '../public/assets/response-json-compat.js';

test('older Chromium can create and read the cached Neon auth response', async () => {
  class LegacyResponse extends Response {}
  Object.defineProperty(LegacyResponse, 'json', { value: undefined, configurable: true });
  const cachedSession = { session: { token: 'example-token' }, user: { id: 'contributor' } };
  assert.equal(typeof LegacyResponse.json, 'undefined');
  ensureResponseJson(LegacyResponse);
  const response = LegacyResponse.json(cachedSession, { status: 200 });
  assert.ok(response instanceof LegacyResponse);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/json');
  assert.deepEqual(await response.json(), cachedSession);
});

test('fallback respects status, statusText and explicit headers without mutating inputs', async () => {
  class LegacyResponse extends Response { static json = undefined; }
  ensureResponseJson(LegacyResponse);
  const headers = new Headers({ 'Content-Type': 'application/problem+json', 'X-Test': 'original' });
  const result = LegacyResponse.json({ message: 'Not signed in' }, { status: 401, statusText: 'Unauthorized', headers });
  assert.equal(result.status, 401);
  assert.equal(result.statusText, 'Unauthorized');
  assert.equal(result.ok, false);
  assert.equal(result.headers.get('Content-Type'), 'application/problem+json');
  assert.equal(result.headers.get('X-Test'), 'original');
  assert.equal(headers.get('Content-Type'), 'application/problem+json');
  assert.deepEqual(await result.json(), { message: 'Not signed in' });
  assert.throws(() => LegacyResponse.json(undefined), TypeError);
});

test('keeps the browser native factory intact and installing twice is harmless', () => {
  const native = Response.json;
  ensureResponseJson();
  assert.equal(Response.json, native);
  class LegacyResponse extends Response { static json = undefined; }
  ensureResponseJson(LegacyResponse);
  const fallback = LegacyResponse.json;
  ensureResponseJson(LegacyResponse);
  assert.equal(LegacyResponse.json, fallback);
});

test('reproduces the old-Chromium SDK failure and signs through the real workspace API with the fallback', async (t) => {
  class LegacyResponse extends Response { static json = undefined; }
  const token = 'header.' + Buffer.from(JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + 3600, sub: 'test-user'
  })).toString('base64url') + '.signature';
  const cachedSession = {
    session: { token, id: 'test-session', userId: 'test-user', expiresAt: new Date(Date.now() + 3600000).toISOString() },
    user: { id: 'test-user', email: 'test@example.org', emailVerified: true },
  };
  const input = { id: 'test-project', operation: 'sign', index: 0, revision: 'test-revision', adult: true, locationConfirmed: true };
  let reads = 0, writes = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).includes('/auth/get-session')) {
      reads++;
      return new LegacyResponse(JSON.stringify(cachedSession), { headers: { 'Content-Type': 'application/json' } });
    }
    assert.equal(url, '/api/workspace');
    writes++;
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer ' + token);
    assert.deepEqual(JSON.parse(options.body), { action: 'external-project', input });
    return new LegacyResponse(JSON.stringify({ saved: true }), { headers: { 'Content-Type': 'application/json' } });
  });
  const oldResponse = globalThis.Response;
  const oldLocation = globalThis.location;
  globalThis.Response = LegacyResponse;
  globalThis.location = new URL('https://vetelladata.com');
  try {
    // The unmodified SDK's first call succeeds over the network, then its
    // cached session path throws exactly the reported browser error.
    const { createAuthClient } = await import('../public/assets/neon-sdk-0.7.0-beta.js');
    const oldAuth = createAuthClient('https://ep-damp-morning-bh9j0g3u.neonauth.c-10.eu-central-1.aws.neon.tech/neondb/auth');
    assert.equal((await oldAuth.getSession()).data.user.id, 'test-user');
    await assert.rejects(oldAuth.getSession(), /Response\.json is not a function/);
    assert.equal(reads, 1);
    assert.equal(writes, 0);

    // Loading the real workspace entry's auth dependency installs the
    // compatibility function. The actual signing API then uses that same
    // cached user and sends the original, unchanged signature request.
    const { api } = await import('../public/assets/workspace-cloud.js');
    assert.deepEqual(await api('external-project', input), { saved: true });
    assert.equal(reads, 1);
    assert.equal(writes, 1);
  } finally {
    globalThis.Response = oldResponse;
    if (oldLocation === undefined) delete globalThis.location;
    else globalThis.location = oldLocation;
  }
});
