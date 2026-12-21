import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cookieFetch, ResponseEncryptionError } from '../src/api/cookieFetch.js';
import { discardResponseKey, responseRecipient } from '../src/api/responseEncryption.js';
import { bootstrapBrowserSessionGroup, logoutRequest } from '../src/api/authApi.js';
import { listenForUnauthorized, setSelectedSessionId } from '../src/auth/session.js';
import { seal, encryptedFetch } from './encryptedFetch.mjs';

process.env.VITE_API_URL = 'https://example.test';
const { apiRequest } = await import('../src/api/client.js');

test('concurrent requests share one non-extractable recipient including bootstrap', async t => {
  discardResponseKey();
  const generate = t.mock.method(crypto.subtle, 'generateKey');
  const keys = new Set();
  t.mock.method(globalThis, 'fetch', encryptedFetch(async (url, options) => {
    keys.add(options.headers['X-Response-Key']);
    assert.equal(options.credentials, 'include');
    if (url.endsWith('browser-session-group')) {
      assert.equal(options.headers['X-CSRF'], '1');
      return new Response(null, { status: 204 });
    }
    return Response.json({ url });
  }));
  const [, ...results] = await Promise.all([bootstrapBrowserSessionGroup(),
    ...Array.from({ length: 8 }, (_, i) => apiRequest('/api/' + i))]);
  assert.equal(generate.mock.callCount(), 1);
  const { privateKey } = await generate.mock.calls[0].result;
  assert.equal(privateKey.extractable, false);
  assert.equal(privateKey.algorithm.modulusLength, 2048);
  assert.equal(privateKey.algorithm.hash.name, 'SHA-256');
  assert.equal(keys.size, 1);
  results.forEach(({ url }, i) => assert.equal(url, 'https://example.test/api/' + i));
});

test('separate tab and reload module contexts use independent keys', async () => {
  const first = await responseRecipient();
  for (const page of ['tab', 'reload']) {
    const context = await import('../src/api/responseEncryption.js?' + page);
    const next = await context.responseRecipient();
    assert.notEqual(next.header, first.header);
    await assert.rejects(next.open(seal(first.header, '{}')));
  }
});

test('confirmed logout rotates the key without interrupting in-flight requests', async t => {
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  t.mock.method(globalThis, 'fetch', encryptedFetch(async url => {
    if (url.endsWith('/logout')) return new Response(null, { status: 204 });
    started.resolve();
    await release.promise;
    return Response.json('done');
  }));
  const before = await responseRecipient();
  const pending = apiRequest('/api/users');
  await started.promise;
  await logoutRequest('tab');
  assert.notEqual((await responseRecipient()).header, before.header);
  release.resolve();
  assert.equal(await pending, 'done');
});

test('encrypted errors retain status, selector, and existing 401/403 handling', async t => {
  const events = [];
  setSelectedSessionId('selected');
  t.after(() => setSelectedSessionId(null));
  t.after(listenForUnauthorized(id => events.push(id)));
  for (const status of [400, 401, 403, 404, 409, 429, 500]) {
    const mock = t.mock.method(globalThis, 'fetch', encryptedFetch(async (_, options) => {
      assert.equal(options.headers['X-Session-Id'], 'selected');
      return Response.json({ message: 'Business error' }, { status });
    }));
    const response = await cookieFetch('/api/test', { headers: { 'X-Session-Id': 'selected' } });
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { message: 'Business error' });
    await assert.rejects(apiRequest('/api/test'), {
      status, message: status === 401 ? /expired/ : status === 403 ? /permission/ : /Business error/,
    });
    mock.mock.restore();
  }
  assert.deepEqual(events, ['selected']);
});

test('rejects plaintext, malformed envelopes, algorithm changes and tampering without retry', async t => {
  const { header } = await responseRecipient();
  const valid = seal(header, '{"ok":true}');
  const altered = index => {
    const parts = valid.data.split('.');
    parts[index] = (parts[index][0] === 'A' ? 'B' : 'A') + parts[index].slice(1);
    return { data: parts.join('.') };
  };
  const parts = valid.data.split('.');
  parts[0] = Buffer.from(' ' + Buffer.from(parts[0], 'base64url').toString()).toString('base64url');
  const cases = [{ ok: true }, { ...valid, extra: true }, { data: 'invalid' },
    seal(header, '{}', { alg: 'RSA-OAEP' }), seal(header, '{}', { enc: 'A128GCM' }),
    seal(header, '{}', { cty: 'text/plain' }), { data: parts.join('.') }, altered(3), altered(4)];
  let current;
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json(current));
  for (current of cases) {
    await assert.rejects(apiRequest('/api/test', { method: 'POST' }), ResponseEncryptionError);
  }
  assert.equal(mock.mock.callCount(), cases.length);
});

test('empty, HEAD, binary downloads and cancellation preserve fetch behavior', async t => {
  const bytes = new Uint8Array([0, 255, 128]);
  const mock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(options.headers['X-Response-Key'], /^[A-Za-z0-9_-]{392}$/);
    if (url === 'file') return new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } });
    return new Response(null, { status: Number(url) });
  });
  assert.equal((await cookieFetch('204')).status, 204);
  assert.equal(await (await cookieFetch('200', { method: 'HEAD' })).text(), '');
  assert.equal((await cookieFetch('401')).status, 401);
  assert.deepEqual(new Uint8Array(await (await cookieFetch('file')).arrayBuffer()), bytes);
  const controller = new AbortController();
  const pending = cookieFetch('200', { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(mock.mock.callCount(), 4);
});
