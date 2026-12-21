import { encryptedFetch } from './encryptedFetch.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adminRequest } from '../src/api/adminRequest.js';
import { bootstrapBrowserSessionGroup, getCurrentUser, loginRequest, logoutRequest } from '../src/api/authApi.js';
import {
  clearSelectedSessionId, connectSession, getSelectedSessionId, listenForUnauthorized,
  removeLegacyAuth, reportUnauthorized, setSelectedSessionId, withSessionLock,
} from '../src/auth/session.js';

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

test('logout posts the displayed session ID with an empty body and accepts 204', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://example.test/api/auth/logout');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.headers['X-Session-Id'], 'current-id');
    assert.equal(options.headers['X-CSRF'], '1');
    assert.equal(options.credentials, 'include');
    assert.equal(options.body, undefined);
    return new Response(null, { status: 204 });
  });
  await logoutRequest('current-id');
  assert.equal(fetch.mock.callCount(), 1);
});

test('browser-group bootstrap is a credentialed CSRF-protected bodyless POST', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://example.test/api/auth/browser-session-group');
    assert.equal(options.method, 'POST');
    assert.equal(options.body, undefined);
    assert.equal(options.credentials, 'include');
    assert.equal(options.headers['X-CSRF'], '1');
    assert.equal(options.headers['X-Session-Id'], undefined);
    return new Response(null, { status: 204 });
  });
  await bootstrapBrowserSessionGroup();
});

test('a streamed 204 completes browser bootstrap before encrypted login', async t => {
  const user = { id: 7, fullName: 'Example User', email: 'user@example.test', role: null, isManager: false, isActive: true };
  const session = { sessionId: 'tab-session', user };
  // Some browsers expose an empty stream instead of a null body on 204.
  const bootstrap = new Response(null, { status: 204 });
  Object.defineProperty(bootstrap, 'body', { value: new Response('').body });
  const read = t.mock.method(bootstrap, 'text');
  const calls = [];
  t.mock.method(globalThis, 'fetch', encryptedFetch(async (url, options) => {
    calls.push(url);
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'include');
    assert.equal(options.headers['X-CSRF'], '1');
    if (calls.length === 1) return bootstrap;
    assert.deepEqual(JSON.parse(options.body), { email: user.email, password: 'password' });
    return Response.json(session);
  }));
  assert.equal(await bootstrapBrowserSessionGroup(), null);
  assert.deepEqual(await loginRequest(user.email, 'password'), session);
  assert.equal(read.mock.callCount(), 0);
  assert.deepEqual(calls, ['https://example.test/api/auth/browser-session-group', 'https://example.test/api/auth/login']);
});

test('login preserves response processing failures without reporting an offline server', async t => {
  const failure = new TypeError('response stream already consumed');
  const response = Response.json({});
  t.mock.method(response, 'text', async () => { throw failure; });
  t.mock.method(globalThis, 'fetch', async () => response);
  await assert.rejects(loginRequest('user@example.test', 'password'), error => {
    assert.match(error.message, /process the server response/);
    assert.equal(error.status, 200);
    assert.equal(error.cause.cause, failure);
    return true;
  });
});

test('session restoration uses the selected tab ID and validates the response selector', async t => {
  const user = { id: 7, fullName: 'Example User', email: 'user@example.test', role: null, isManager: false, isActive: true };
  t.mock.method(globalThis, 'fetch', encryptedFetch(async (url, options) => {
    assert.equal(url, 'https://example.test/api/auth/me');
    assert.equal(options.headers['X-Session-Id'], 'tab-session');
    return Response.json(user, { headers: { 'X-Session-Id': 'tab-session' } });
  }));
  assert.deepEqual(await getCurrentUser('tab-session'), { user, sessionId: 'tab-session' });
  await assert.rejects(getCurrentUser(null), { status: 401 });
  assert.equal(fetch.mock.callCount(), 1);
});

test('logout does not confirm a network failure or unexpected success response', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('offline'); });
  await assert.rejects(logoutRequest('current-id'), /Unable to reach the server/);
  fetchMock.mock.mockImplementation(encryptedFetch(async () => Response.json({})));
  await assert.rejects(logoutRequest('current-id'), /did not confirm logout/);
});

test('only protected 401s trigger revalidation', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }));
  const reported = [];
  const stop = listenForUnauthorized(() => reported.push(401));
  t.after(stop);

  await assert.rejects(loginRequest('employee@example.test', 'password'), /incorrect/);
  assert.deepEqual(reported, []);
  await assert.rejects(adminRequest('services'), /session has expired/);
  await assert.rejects(apiRequest('/api/performance'), /session has expired/);
  assert.deepEqual(reported, [401, 401]);
});

test('admin and API clients send the tab selector and tag 401s with the request selector', async t => {
  const data = new Map([['performance-hub.tab-session-id', 'current-tab']]);
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  mockGlobal(t, 'window', { sessionStorage: storage, localStorage: { removeItem() {} } });
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url, options.headers['X-Session-Id']]);
    return new Response(null, { status: 401 });
  });
  const reported = [];
  const stop = listenForUnauthorized(sessionId => reported.push(sessionId));
  t.after(stop);
  await assert.rejects(adminRequest('admin/users'), /session has expired/i);
  await assert.rejects(apiRequest('/api/objectives/mine'), /session has expired/i);
  assert.deepEqual(calls, [
    ['https://example.test/api/admin/users', 'current-tab'],
    ['https://example.test/api/objectives/mine', 'current-tab'],
  ]);
  assert.deepEqual(reported, ['current-tab', 'current-tab']);
});

test('browser-wide logout broadcast clears only the receiving tab selector', async t => {
  const makeStorage = () => {
    const data = new Map();
    return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  };
  const channels = new Set();
  class TestChannel {
    constructor() { this.listeners = new Set(); channels.add(this); }
    addEventListener(name, listener) { if (name === 'message') this.listeners.add(listener); }
    removeEventListener(name, listener) { if (name === 'message') this.listeners.delete(listener); }
    postMessage(data) { for (const channel of channels) if (channel !== this) queueMicrotask(() => channel.listeners.forEach(listener => listener({ data }))); }
    close() { channels.delete(this); }
  }
  mockGlobal(t, 'window', { sessionStorage: makeStorage(), localStorage: makeStorage() });
  mockGlobal(t, 'BroadcastChannel', TestChannel);
  setSelectedSessionId('account-session');
  const peer = connectSession();
  const sender = connectSession();
  sender.publishLogout();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(getSelectedSessionId(), null);
  peer.close(); sender.close();
});

test('all write methods include CSRF and cookies, including public OTP', async t => {
  const { requestPasswordSetupOtp } = await import('../src/api/authApi.js');
  const mock = t.mock.method(globalThis, 'fetch', encryptedFetch(async () => Response.json({})));
  await requestPasswordSetupOtp('person@example.test');
  for (const method of ['PUT', 'PATCH', 'DELETE']) await apiRequest('/api/example', { method });
  for (const { arguments: [, options] } of mock.mock.calls) {
    assert.equal(options.credentials, 'include');
    assert.equal(options.headers['X-CSRF'], '1');
    assert.equal(options.headers.Authorization, undefined);
  }
});

test('legacy cleanup preserves unrelated storage', async t => {
  const store = () => {
    const data = new Map([['performance-hub.access-token', 'old'], ['performance-hub.session', 'legacy'],
      ['performance-hub.tab-session-id', 'tab-session'], ['theme', 'dark']]);
    return { data, removeItem: key => data.delete(key) };
  };
  const stores = { localStorage: store(), sessionStorage: store() };
  mockGlobal(t, 'window', stores);
  removeLegacyAuth();
  assert.deepEqual([...stores.localStorage.data], [['theme', 'dark']]);
  assert.deepEqual([...stores.sessionStorage.data], [['performance-hub.tab-session-id', 'tab-session'], ['theme', 'dark']]);
});

test('selector storage is tab-local and clears only the expected session', t => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  mockGlobal(t, 'window', { sessionStorage: storage, localStorage: { removeItem() {} } });
  setSelectedSessionId('first');
  assert.equal(getSelectedSessionId(), 'first');
  assert.equal(clearSelectedSessionId('different'), false);
  assert.equal(getSelectedSessionId(), 'first');
  assert.equal(clearSelectedSessionId('first'), true);
  assert.equal(getSelectedSessionId(), null);
});

test('401 notifications carry the request selector for stale-response filtering', t => {
  const sessions = [];
  const stop = listenForUnauthorized(sessionId => sessions.push(sessionId));
  t.after(stop);
  reportUnauthorized('old-tab-session');
  reportUnauthorized();
  assert.deepEqual(sessions, ['old-tab-session', null]);
});

test('authentication mutations use one exclusive Web Lock', async t => {
  const calls = [];
  mockGlobal(t, 'navigator', { locks: { request: async (name, options, task) => {
    calls.push([name, options.mode]);
    return task();
  } } });
  await withSessionLock('exclusive', async () => 'done');
  assert.deepEqual(calls, [['performance-hub.auth-mutation', 'exclusive']]);
});

test('authentication fallback lock serializes concurrent work when Web Locks are unavailable', async t => {
  class TestChannel {
    addEventListener() {}
    postMessage() {}
  }
  mockGlobal(t, 'navigator', {});
  mockGlobal(t, 'BroadcastChannel', TestChannel);
  let active = 0;
  let maximum = 0;
  const worker = () => withSessionLock('exclusive', async () => {
    active++;
    maximum = Math.max(maximum, active);
    await new Promise(resolve => setTimeout(resolve, 30));
    active--;
  });
  await Promise.all([worker(), worker()]);
  assert.equal(maximum, 1);
});
