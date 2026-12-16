const OWNER_KEY = 'performance-hub.active-tab';
export const INACTIVE_TAB_MESSAGE = 'Your session is now active in another tab.';

let isCurrentTab;

export function assertActiveTab() {
  if (isCurrentTab && !isCurrentTab()) throw new Error(INACTIVE_TAB_MESSAGE);
}

export function connectActiveTab({ onDeactivate, onSession }) {
  const tabWindow = window;
  const tabDocument = document;
  // A duplicated tab can inherit sessionStorage. Its document still gets a fresh ID.
  const tabId = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte =>
    byte.toString(16).padStart(2, '0')).join('');
  let channel;
  let claimed = false;
  try { channel = new BroadcastChannel(OWNER_KEY); } catch { /* Ownership still uses storage events. */ }

  function owner() {
    try { return localStorage.getItem(OWNER_KEY); } catch { return null; }
  }

  function isOwner() {
    return claimed && owner() === tabId;
  }

  function syncOwner() {
    const nextOwner = owner();
    if (!claimed || nextOwner === tabId) return;
    claimed = false;
    const session = onDeactivate();
    if (nextOwner && session) channel?.postMessage({ target: nextOwner, session });
  }

  function handleStorage(event) {
    if (event.key === OWNER_KEY || event.key === null) syncOwner();
  }

  function handleMessage({ data }) {
    syncOwner();
    if (data?.target !== tabId || typeof data.session?.token !== 'string' || !data.session.token) return;
    if (isOwner()) {
      onSession(data.session);
    } else {
      // Another tab may have claimed ownership while the handoff was in transit.
      const nextOwner = owner();
      if (nextOwner && nextOwner !== tabId) channel.postMessage({ target: nextOwner, session: data.session });
    }
  }

  isCurrentTab = isOwner;
  channel?.addEventListener('message', handleMessage);
  tabWindow.addEventListener('storage', handleStorage);
  tabWindow.addEventListener('pageshow', syncOwner);
  tabWindow.addEventListener('focus', syncOwner);
  tabDocument.addEventListener('visibilitychange', syncOwner);

  return {
    isOwner,
    claim() {
      const previousOwner = owner();
      try {
        localStorage.setItem(OWNER_KEY, tabId);
      } catch {
        throw new Error('Browser storage is unavailable. Allow browser storage and try again.');
      }
      claimed = true;
      channel?.postMessage({ claimed: tabId });
      return previousOwner !== null && previousOwner !== tabId && !!channel;
    },
    close() {
      claimed = false;
      channel?.close();
      tabWindow.removeEventListener('storage', handleStorage);
      tabWindow.removeEventListener('pageshow', syncOwner);
      tabWindow.removeEventListener('focus', syncOwner);
      tabDocument.removeEventListener('visibilitychange', syncOwner);
      // Leave the owner record in place so closing any tab cannot overwrite a newer claim.
    },
  };
}
