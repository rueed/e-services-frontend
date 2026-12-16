import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adminRequest } from '../src/api/adminRequest.js';
import { loginRequest, logoutRequest } from '../src/api/authApi.js';
import { connectLogout, listenForUnauthorized, logoutApplies, tokenExpiration, tokenSessionId } from '../src/auth/session.js';

process.env.VITE_API_URL = 'https://example.test';
const { apiRequest } = await import('../src/api/client.js');

function mockGlobal(t, name, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, name, original);
    else delete globalThis[name];
  });
}

test('logout posts a bearer token with an empty body and accepts 204', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://example.test/api/auth/logout');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer current-token');
    assert.equal(options.body, undefined);
    return new Response(null, { status: 204 });
  });
  await logoutRequest('current-token');
  assert.equal(fetch.mock.callCount(), 1);
});

test('logout does not confirm a network failure or unexpected success response', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('offline'); });
  await assert.rejects(logoutRequest('current-token'), /Unable to reach the server/);
  fetchMock.mock.mockImplementation(async () => new Response('{}'));
  await assert.rejects(logoutRequest('current-token'), /did not confirm logout/);
});

test('only protected 401s report the token attached to the request', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }));
  mockGlobal(t, 'sessionStorage', { getItem: () => 'performance-token' });
  const reported = [];
  const stop = listenForUnauthorized(token => reported.push(token));
  t.after(stop);

  await assert.rejects(loginRequest('employee@example.test', 'password'), /incorrect/);
  assert.deepEqual(reported, []);
  await assert.rejects(adminRequest('services', 'admin-token'), /session has expired/);
  await assert.rejects(apiRequest('/api/performance'), /session has expired/);
  assert.deepEqual(reported, ['admin-token', 'performance-token']);
});

test('expiration uses the server-issued JWT exp claim', () => {
  const exp = 1_800_000_000;
  const payload = Buffer.from(JSON.stringify({ exp, iat: exp - 8 * 3600 })).toString('base64url');
  assert.equal(tokenExpiration(`header.${payload}.signature`), exp * 1000);
  assert.equal(tokenExpiration('malformed-token'), null);
});

test('logout targets the exact jti, including when one user has two sessions', () => {
  const payload = Buffer.from(JSON.stringify({ jti: 'device-A' })).toString('base64url');
  const sessionId = tokenSessionId(`header.${payload}.signature`);
  assert.equal(sessionId, 'device-A');
  const session = { accountId: '7', sessionId };
  assert.ok(logoutApplies(session, { sessionId }));
  assert.ok(!logoutApplies(session, { accountId: '7', sessionId: 'device-B' }));
  assert.ok(!logoutApplies(session, { accountId: '7', completedAt: Date.now() }));
  assert.ok(!logoutApplies({}, {}));
});

test('storage events deliver logout when BroadcastChannel is unavailable', t => {
  const windowTarget = new EventTarget();
  const message = { sessionId: 'device-A' };
  mockGlobal(t, 'window', windowTarget);
  mockGlobal(t, 'BroadcastChannel', undefined);
  mockGlobal(t, 'localStorage', {
    setItem(key, newValue) {
      windowTarget.dispatchEvent(Object.assign(new Event('storage'), { key, newValue }));
    },
    removeItem() {},
  });
  const received = [];
  const sender = connectLogout(() => {});
  const receiver = connectLogout(value => received.push(value));
  try {
    sender.publish(message);
    assert.deepEqual(received, [message]);
  } finally {
    sender.close();
    receiver.close();
  }
});

test('BroadcastChannel delivers logout without local storage', { timeout: 2000 }, async t => {
  mockGlobal(t, 'window', new EventTarget());
  mockGlobal(t, 'localStorage', undefined);
  const message = { sessionId: 'device-A' };
  const sender = connectLogout(() => {});
  const { promise, resolve } = Promise.withResolvers();
  const receiver = connectLogout(resolve);
  const closeChannels = () => { sender.close(); receiver.close(); };
  t.signal.addEventListener('abort', closeChannels, { once: true });
  try {
    sender.publish(message);
    assert.deepEqual(await promise, message);
  } finally {
    t.signal.removeEventListener('abort', closeChannels);
    closeChannels();
  }
});
