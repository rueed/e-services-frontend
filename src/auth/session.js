export const TOKEN_KEY = 'performance-hub.access-token';
export const SESSION_KEY = 'performance-hub.session';
const LOGOUT_KEY = 'performance-hub.logout';
const unauthorized = new EventTarget();

export function reportUnauthorized(token) {
  if (token) unauthorized.dispatchEvent(new CustomEvent('unauthorized', { detail: token }));
}

export function listenForUnauthorized(clearSession) {
  const receive = event => clearSession(event.detail);
  unauthorized.addEventListener('unauthorized', receive);
  return () => unauthorized.removeEventListener('unauthorized', receive);
}

export function tokenExpiration(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(payload));
    const expiresAt = exp * 1000;
    return typeof exp === 'number' && Number.isFinite(expiresAt) ? expiresAt : null;
  } catch {
    return null;
  }
}

export function logoutApplies(session, message) {
  return session.accountId === message.accountId && session.establishedAt <= message.completedAt;
}

export function connectLogout(receive) {
  let channel;
  let lastMessage;
  try {
    channel = new BroadcastChannel(LOGOUT_KEY);
  } catch {
    // Storage events cover browsers where BroadcastChannel is unavailable.
  }

  function handleMessage(message) {
    if (typeof message?.accountId === 'string' && Number.isFinite(message.startedAt) &&
        Number.isFinite(message.completedAt) && message.completedAt >= message.startedAt) {
      if (lastMessage?.accountId === message.accountId && lastMessage.startedAt === message.startedAt &&
          lastMessage.completedAt === message.completedAt) return;
      lastMessage = message;
      receive(message);
    }
  }
  function handleStorage(event) {
    if (event.key !== LOGOUT_KEY || !event.newValue) return;
    try { handleMessage(JSON.parse(event.newValue)); } catch { /* Ignore invalid messages. */ }
  }
  function handleBroadcast(event) {
    handleMessage(event.data);
  }

  channel?.addEventListener('message', handleBroadcast);
  window.addEventListener('storage', handleStorage);
  return {
    publish(message) {
      channel?.postMessage(message);
      // Also notify tabs that could only subscribe through storage.
      try {
        localStorage.setItem(LOGOUT_KEY, JSON.stringify(message));
        localStorage.removeItem(LOGOUT_KEY);
      } catch {
        // BroadcastChannel still works when local storage is blocked.
      }
    },
    close() {
      channel?.close();
      window.removeEventListener('storage', handleStorage);
    },
  };
}
