const OWNER_KEY = 'performance-hub.active-tab';
export const INACTIVE_TAB_MESSAGE = 'Please continue using E-Services in your active browser tab.';

let isCurrentTab;

export function assertActiveTab() {
  if (isCurrentTab && !isCurrentTab()) throw new Error(INACTIVE_TAB_MESSAGE);
}

export function connectActiveTab({ onDeactivate, onSession, getSession }) {
  const tabWindow = window;
  const tabDocument = document;
  // A duplicate can inherit sessionStorage, but never the document's live identity.
  const tabId = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte =>
    byte.toString(16).padStart(2, '0')).join('');
  let channel;
  let claimed = false;
  let started = false;
  let closed = false;
  try { channel = new BroadcastChannel(OWNER_KEY); } catch { /* Storage still coordinates ownership. */ }

  function owner() {
    try { return localStorage.getItem(OWNER_KEY); } catch { return null; }
  }

  function isOwner() {
    return claimed && !closed && owner() === tabId;
  }

  function syncOwner() {
    const target = owner();
    if (!claimed || target === tabId) return;
    claimed = false;
    const session = onDeactivate();
    if (target && session) channel?.postMessage({ target, session });
  }

  function handleStorage(event) {
    if (event.key === OWNER_KEY || event.key === null) syncOwner();
  }

  function handleMessage({ data }) {
    const wasClaimed = claimed;
    syncOwner();
    // The last owner may have closed before it could hand off. A surviving
    // peer can supply a copy, but only to the current storage winner.
    if (!wasClaimed && data?.needsSession && data.claimed === owner()) {
      const session = getSession?.();
      if (session) channel.postMessage({ target: data.claimed, session });
    }
    if (data?.target !== tabId || !data.session?.token || typeof data.session.token !== 'string') return;
    if (isOwner()) onSession(data.session);
    else {
      // Forward only to the current winner if a third tab overtook this handoff.
      const target = owner();
      if (target && target !== tabId) channel.postMessage({ target, session: data.session });
    }
  }

  function guard(event) {
    if (!claimed || isOwner()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    syncOwner();
  }

  function claim({ manual = false, needsSession = false } = {}) {
    if (closed || (started && !manual)) return false;
    started = true;
    const previous = owner();
    const navigation = tabWindow.performance?.getEntriesByType?.('navigation')[0];
    // Reloading an already displaced tab must not steal focus from its successor.
    const inheritedId = tabWindow.sessionStorage?.getItem(OWNER_KEY);
    if (!manual && previous && inheritedId && ['reload', 'back_forward'].includes(navigation?.type) &&
        inheritedId !== previous) {
      onDeactivate();
      return false;
    }
    tabWindow.sessionStorage?.setItem(OWNER_KEY, tabId);
    localStorage.setItem(OWNER_KEY, tabId);
    claimed = true;
    channel?.postMessage({ claimed: tabId, needsSession });
    syncOwner();
    return Boolean(previous && channel);
  }

  isCurrentTab = isOwner;
  channel?.addEventListener('message', handleMessage);
  tabWindow.addEventListener('storage', handleStorage);
  tabWindow.addEventListener('pageshow', syncOwner);
  tabWindow.addEventListener('focus', syncOwner);
  tabDocument.addEventListener('visibilitychange', syncOwner);
  const actions = ['click', 'submit', 'keydown', 'pointerdown', 'input'];
  for (const type of actions) tabDocument.addEventListener(type, guard, true);

  return {
    isOwner,
    claim,
    close() {
      closed = true;
      channel?.close();
      tabWindow.removeEventListener('storage', handleStorage);
      tabWindow.removeEventListener('pageshow', syncOwner);
      tabWindow.removeEventListener('focus', syncOwner);
      tabDocument.removeEventListener('visibilitychange', syncOwner);
      for (const type of actions) tabDocument.removeEventListener(type, guard, true);
      // Never remove another tab's claim during unload. A fresh tab or explicit
      // continuation can replace a stale owner even after a crash.
    },
  };
}
