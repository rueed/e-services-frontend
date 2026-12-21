import { discardResponseKey } from '../api/responseEncryption.js';

const SESSION_KEY = 'performance-hub.tab-session-id';
const CHANNEL = 'performance-hub.browser-session';
const LOCK_NAME = 'performance-hub.auth-mutation';
const LOCK_CHANNEL = 'performance-hub.auth-lock';
const unauthorized = new EventTarget();
const fallbackHeld = new Map();
const fallbackRequests = new Map();
let lockChannel;
let memorySessionId = null;

function randomId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function getSelectedSessionId() {
  try { return window.sessionStorage.getItem(SESSION_KEY); }
  catch { return memorySessionId; }
}

export function setSelectedSessionId(sessionId) {
  memorySessionId = typeof sessionId === 'string' && sessionId.trim() ? sessionId : null;
  try {
    if (memorySessionId) window.sessionStorage.setItem(SESSION_KEY, memorySessionId);
    else window.sessionStorage.removeItem(SESSION_KEY);
  } catch { /* In-memory auth remains available when storage is blocked. */ }
}

export function clearSelectedSessionId(expectedSessionId) {
  if (expectedSessionId && getSelectedSessionId() !== expectedSessionId) return false;
  setSelectedSessionId(null);
  return true;
}

export function removeLegacyAuth() {
  for (const store of ['localStorage', 'sessionStorage']) {
    try {
      for (const key of ['access-token', 'session', 'active-tab', 'current-session', 'logout']) {
        window[store].removeItem('performance-hub.' + key);
      }
    } catch { /* Cookie authentication works without storage. */ }
  }
  try { window.localStorage.removeItem(SESSION_KEY); } catch { /* The selector belongs only in sessionStorage. */ }
}

export function reportUnauthorized(sessionId) {
  const event = new Event('unauthorized');
  Object.defineProperty(event, 'sessionId', { value: sessionId ?? null });
  unauthorized.dispatchEvent(event);
}

export function listenForUnauthorized(receive) {
  const listener = event => receive(event.sessionId);
  unauthorized.addEventListener('unauthorized', listener);
  return () => unauthorized.removeEventListener('unauthorized', listener);
}

export function connectSession(onBrowserLogout) {
  let channel;
  try { channel = new BroadcastChannel(CHANNEL); } catch { /* Server revocation is enforced on the next protected request. */ }
  const handleMessage = event => {
    if (event.data?.type !== 'logout') return;
    discardResponseKey();
    clearSelectedSessionId();
    onBrowserLogout?.();
  };
  channel?.addEventListener('message', handleMessage);
  return {
    publishLogout() { channel?.postMessage({ type: 'logout' }); },
    close() { channel?.removeEventListener('message', handleMessage); channel?.close(); },
  };
}

function getLockChannel() {
  if (lockChannel) return lockChannel;
  try { lockChannel = new BroadcastChannel(LOCK_CHANNEL); } catch { return null; }
  lockChannel.addEventListener('message', event => {
    const message = event.data;
    if (!message || typeof message.name !== 'string') return;
    const now = Date.now();
    const requests = fallbackRequests.get(message.name) ?? new Map();
    if (message.type === 'request') requests.set(message.token, now);
    if (message.type === 'cancel' || message.type === 'active' || message.type === 'released') requests.delete(message.token);
    fallbackRequests.set(message.name, requests);
    if (message.type === 'request') {
      const active = fallbackHeld.get(message.name);
      if (active) lockChannel.postMessage({ type: 'active', name: message.name, token: active.token, expiresAt: active.expiresAt });
    }
    if (message.type === 'active') fallbackHeld.set(message.name, { token: message.token, expiresAt: message.expiresAt });
    if (message.type === 'released' && fallbackHeld.get(message.name)?.token === message.token) fallbackHeld.delete(message.name);
  });
  return lockChannel;
}

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

async function withBroadcastLock(task) {
  const channel = getLockChannel();
  if (!channel) return task();
  const token = randomId();
  const local = fallbackHeld.get(LOCK_NAME);
  if (local && local.expiresAt > Date.now()) {
    while (fallbackHeld.get(LOCK_NAME)?.token === local.token && local.expiresAt > Date.now()) await delay(25);
  }

  while (true) {
    const now = Date.now();
    const held = fallbackHeld.get(LOCK_NAME);
    if (held && held.expiresAt > now) { await delay(30); continue; }
    if (held) fallbackHeld.delete(LOCK_NAME);
    const requests = fallbackRequests.get(LOCK_NAME) ?? new Map();
    for (const [id, requestedAt] of requests) if (now - requestedAt > 1500) requests.delete(id);
    requests.set(token, now);
    fallbackRequests.set(LOCK_NAME, requests);
    channel.postMessage({ type: 'request', name: LOCK_NAME, token });
    await delay(45);
    const active = fallbackHeld.get(LOCK_NAME);
    if (active && active.token !== token && active.expiresAt > Date.now()) {
      requests.delete(token);
      channel.postMessage({ type: 'cancel', name: LOCK_NAME, token });
      await delay(40);
      continue;
    }
    const winner = [...requests.entries()].sort((left, right) => left[0].localeCompare(right[0]))[0]?.[0];
    if (winner !== token) {
      requests.delete(token);
      channel.postMessage({ type: 'cancel', name: LOCK_NAME, token });
      await delay(70);
      continue;
    }
    const expiresAt = Date.now() + 45000;
    fallbackHeld.set(LOCK_NAME, { token, expiresAt });
    requests.clear();
    channel.postMessage({ type: 'active', name: LOCK_NAME, token, expiresAt });
    try { return await task(); }
    finally {
      fallbackHeld.delete(LOCK_NAME);
      channel.postMessage({ type: 'released', name: LOCK_NAME, token });
    }
  }
}

export function withSessionLock(mode, task) {
  const locks = globalThis.navigator?.locks;
  if (locks?.request) return locks.request(LOCK_NAME, { mode }, task);
  return withBroadcastLock(task);
}
