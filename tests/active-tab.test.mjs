import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adminRequest } from '../src/api/adminRequest.js';
import { getCurrentUser, logoutRequest } from '../src/api/authApi.js';
import { connectActiveTab, INACTIVE_TAB_MESSAGE } from '../src/auth/activeTab.js';

process.env.VITE_API_URL = 'https://example.test';
const { apiRequest } = await import('../src/api/client.js');

function fakeBrowser(t, broadcast = true) {
  const window = new EventTarget();
  const document = new EventTarget();
  const storage = new Map();
  const channels = new Set();
  const tasks = [];

  class TabChannel extends EventTarget {
    constructor() {
      super();
      channels.add(this);
    }
    postMessage(data) {
      for (const other of channels) {
        if (other !== this) tasks.push(() => {
          if (channels.has(other)) other.dispatchEvent(new MessageEvent('message', { data }));
        });
      }
    }
    close() {
      channels.delete(this);
    }
  }

  const globals = {
    window,
    document,
    BroadcastChannel: broadcast ? TabChannel : undefined,
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem(key, value) {
        storage.set(key, value);
        tasks.push(() => window.dispatchEvent(Object.assign(new Event('storage'), { key })));
      },
    },
  };
  for (const [name, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }

  return {
    storage,
    flush() {
      while (tasks.length) tasks.shift()();
    },
  };
}

function openTab(t, { onDeactivate = () => null, onSession = () => {} } = {}) {
  const tab = connectActiveTab({ onDeactivate, onSession });
  t.after(() => tab.close());
  return tab;
}

test('a new tab gets a unique ID and takes over the session without storing a token in localStorage', t => {
  const browser = fakeBrowser(t);
  const session = { token: 'session-token', accountId: '5', establishedAt: 100 };
  let deactivations = 0;
  const first = openTab(t, { onDeactivate: () => { deactivations += 1; return session; } });
  first.claim();
  const [firstId] = browser.storage.values();

  const received = [];
  const second = openTab(t, { onSession: value => received.push(value) });
  second.claim();
  const [secondId] = browser.storage.values();
  assert.notEqual(firstId, secondId);
  assert.equal(first.isOwner(), false);
  assert.equal(second.isOwner(), true);
  browser.flush();

  assert.equal(deactivations, 1);
  assert.deepEqual(received, [session]);
  assert.deepEqual([...browser.storage.values()], [secondId]);
});

test('storage-only ownership handles refresh and ignores inactive tab closure', t => {
  const browser = fakeBrowser(t, false);
  let deactivations = 0;
  const first = openTab(t, { onDeactivate: () => { deactivations += 1; } });
  first.claim();
  const second = openTab(t);
  second.claim();
  browser.flush();
  assert.equal(deactivations, 1);

  first.close();
  assert.equal(second.isOwner(), true);
  second.close();
  const refreshed = openTab(t);
  refreshed.claim();
  browser.flush();
  assert.equal(refreshed.isOwner(), true);
  assert.equal(deactivations, 1);
});

test('rapid tab claims deliver the session to the latest owner', t => {
  const browser = fakeBrowser(t);
  const session = { token: 'session-token', accountId: '5', establishedAt: 100 };
  const first = openTab(t, { onDeactivate: () => session });
  first.claim();
  const secondSession = [];
  const second = openTab(t, { onSession: value => secondSession.push(value) });
  second.claim();
  const thirdSession = [];
  const third = openTab(t, { onSession: value => thirdSession.push(value) });
  third.claim();
  browser.flush();

  assert.equal(first.isOwner(), false);
  assert.equal(second.isOwner(), false);
  assert.equal(third.isOwner(), true);
  assert.deepEqual(secondSession, []);
  assert.deepEqual(thirdSession, [session]);
});

test('all protected clients block requests as soon as another tab claims ownership', async t => {
  const browser = fakeBrowser(t);
  const tab = openTab(t);
  tab.claim();
  const [key] = browser.storage.keys();
  localStorage.setItem(key, 'another-tab');
  const fetchMock = t.mock.method(globalThis, 'fetch');

  for (const request of [
    () => apiRequest('/api/performance'),
    () => adminRequest('services', 'token'),
    () => getCurrentUser('token'),
    () => logoutRequest('token'),
  ]) {
    await assert.rejects(request, { message: INACTIVE_TAB_MESSAGE });
  }
  assert.equal(fetchMock.mock.callCount(), 0);
});

test('displaced tabs cannot reclaim on focus, visibility, pageshow or another automatic claim', t => {
  const browser = fakeBrowser(t);
  let count = 0;
  const displaced = openTab(t, { onDeactivate: () => count++ });
  displaced.claim();
  const winner = openTab(t);
  winner.claim();
  const action = new Event('submit', { cancelable: true });
  document.dispatchEvent(action);
  assert.equal(action.defaultPrevented, true);
  browser.flush();
  for (const type of ['focus', 'pageshow']) window.dispatchEvent(new Event(type));
  document.dispatchEvent(new Event('visibilitychange'));
  displaced.claim();
  assert.equal(count, 1);
  assert.ok(winner.isOwner());
  winner.close();
  assert.ok(!displaced.isOwner());
  displaced.claim({ manual: true });
  assert.ok(displaced.isOwner());
});

test('blocked refresh and restored documents respect a different saved owner', t => {
  const browser = fakeBrowser(t);
  const first = openTab(t);
  first.claim();
  window.sessionStorage = { getItem: () => 'displaced', setItem: () => assert.fail('unexpected claim') };
  for (const type of ['reload', 'back_forward']) {
    window.performance = { getEntriesByType: () => [{ type }] };
    let blocked = false;
    const tab = openTab(t, { onDeactivate: () => { blocked = true; } });
    tab.claim();
    browser.flush();
    assert.ok(blocked);
    assert.ok(first.isOwner());
    tab.close();
  }
});
