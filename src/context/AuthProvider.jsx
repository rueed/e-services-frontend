import { useCallback, useEffect, useRef, useState } from 'react';
import InactiveTab from '../components/InactiveTab';
import { getCurrentUser, loginRequest, logoutRequest } from '../api/authApi';
import { assertActiveTab, connectActiveTab } from '../auth/activeTab';
import { connectLogout, listenForUnauthorized, logoutApplies, SESSION_KEY, TOKEN_KEY, tokenExpiration, tokenSessionId } from '../auth/session';
import { AuthContext } from './AuthContext';

const HANDOFF_WAIT_MS = 5000;

// Only the session identifier is shared persistently. Bearer tokens stay in
// sessionStorage and move between live documents over the existing channel.
const CURRENT_SESSION = 'performance-hub.current-session';

function newSessionId() {
  return crypto.getRandomValues(new Uint32Array(4)).join('-');
}

function readSession() {
  try {
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    const metadata = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null');
    const sessionId = tokenSessionId(token) || metadata?.sessionId;
    const current = localStorage.getItem(CURRENT_SESSION);
    if (current !== null && sessionId !== current) return null;
    return { token, sessionId };
  } catch {
    return null;
  }
}

function storeSession(session) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ sessionId: session.sessionId }));
  sessionStorage.setItem(TOKEN_KEY, session.token);
}

export function AuthProvider({ children }) {
  const active = useRef(null);
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [tabReady, setTabReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [tabInactive, setTabInactive] = useState(false);

  const generation = useRef(0);
  const tabConnection = useRef(null);
  const logoutPending = useRef(null);
  const logoutConnection = useRef(null);

  const clearSession = useCallback(expectedToken => {
    if (!expectedToken || active.current?.token !== expectedToken) return;
    generation.current += 1;
    active.current = null;
    logoutPending.current = null;

    try {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Continue logout even if storage is unavailable.
    }

    setToken(null);
    setUser(null);
    setSessionError('');
    setLoading(false);
    setLoggingOut(false);
    setLogoutError('');
  }, []);

  const endSession = useCallback(expectedToken => {
    const session = active.current;
    if (!session || session.token !== expectedToken) return;
    clearSession(expectedToken);
    if (session.sessionId) logoutConnection.current?.publish({ sessionId: session.sessionId });
  }, [clearSession]);

  useEffect(() => {
    const connection = connectLogout(message => {
      if (logoutApplies(active.current, message)) clearSession(active.current.token);
    });
    logoutConnection.current = connection;
    const stopListening = listenForUnauthorized(endSession);
    return () => {
      logoutConnection.current = null;
      connection.close();
      stopListening();
    };
  }, [clearSession, endSession]);

  useEffect(() => {
    let timer;
    let awaitingSession = false;
    let disposed = false;
    function finishStartup() {
      clearTimeout(timer);
      awaitingSession = false;
      setTabReady(true);
    }
    const connection = connectActiveTab({
      getSession: readSession,
      onDeactivate() {
        // No logout, navigation or credential removal on ownership loss.
        generation.current += 1;
        finishStartup();
        setTabInactive(true);
        setUser(null);
        return active.current;
      },
      onSession(session) {
        if (!awaitingSession || active.current || !connection.isOwner()) return;
        try {
          const current = localStorage.getItem(CURRENT_SESSION);
          if (!session.sessionId || (current !== null && current !== session.sessionId)) return;
          storeSession(session);
          active.current = session;
          setToken(session.token);
          finishStartup();
        } catch {
          setStorageError(true);
        }
      },
    });
    function start(manual = false) {
      if (disposed) return;
      try {
        const session = readSession();
        active.current = session;
        const canTransfer = connection.claim({ manual, needsSession: !session });
        if (!connection.isOwner()) return;
        if (session && !session.sessionId) {
          // A pre-upgrade token may not contain jti. Carry a local nonce
          // through handoffs rather than matching by user or time.
          session.sessionId = newSessionId();
          storeSession(session);
        }
        setToken(session?.token ?? null);
        setTabInactive(false);
        setLoading(true);
        setSessionError('');
        setTabReady(false);
        awaitingSession = canTransfer && !session;
        const wait = localStorage.getItem(CURRENT_SESSION) ? HANDOFF_WAIT_MS : 1000;
        timer = setTimeout(finishStartup, awaitingSession ? wait : 0);
      } catch {
        setStorageError(true);
      }
    }
    tabConnection.current = { isOwner: connection.isOwner, resume: () => start(true) };
    // StrictMode cleans up its probe effect before this microtask runs.
    queueMicrotask(() => start());
    return () => {
      disposed = true;
      clearTimeout(timer);
      tabConnection.current = null;
      connection.close();
    };
  }, []);

  useEffect(() => {
    if (!tabReady || tabInactive) return;
    const controller = new AbortController();
    const version = generation.current;
    const session = active.current;

    async function restoreSession() {
      if (!session || !tabConnection.current?.isOwner()) {
        setLoading(false);
        return;
      }

      const expiresAt = tokenExpiration(session.token);
      if (expiresAt !== null && expiresAt <= Date.now()) {
        endSession(session.token);
        return;
      }

      try {
        const signal = AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(15000),
        ]);

        const restoredUser = await getCurrentUser(session.token, signal);

        if (!controller.signal.aborted && version === generation.current && tabConnection.current?.isOwner()) {
          setUser(restoredUser);
          setSessionError('');
        }
      } catch (error) {
        if (controller.signal.aborted || version !== generation.current) {
          return;
        }

        if (error.status === 401) {
          endSession(session.token);
        } else {
          setSessionError(error.message);
        }
      } finally {
        if (!controller.signal.aborted && version === generation.current) {
          setLoading(false);
        }
      }
    }

    restoreSession();

    return () => controller.abort();
  }, [attempt, endSession, tabReady, tabInactive]);

  useEffect(() => {
    if (!token) return;
    const expiresAt = tokenExpiration(token);
    if (expiresAt === null) return;
    let timer;
    function checkExpiration() {
      clearTimeout(timer);
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) endSession(token);
      else timer = setTimeout(checkExpiration, Math.min(remaining, 2_147_483_647));
    }
    checkExpiration();
    window.addEventListener('focus', checkExpiration);
    document.addEventListener('visibilitychange', checkExpiration);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', checkExpiration);
      document.removeEventListener('visibilitychange', checkExpiration);
    };
  }, [token, endSession]);

  async function login(email, password) {
    const connection = tabConnection.current;
    assertActiveTab();
    const version = ++generation.current;
    const result = await loginRequest(email, password);

    if (!connection || version !== generation.current || connection !== tabConnection.current ||
        !connection.isOwner()) {
      return;
    }

    const session = { token: result.token, sessionId: tokenSessionId(result.token) || newSessionId() };
    storeSession(session);
    localStorage.setItem(CURRENT_SESSION, session.sessionId);

    active.current = session;
    setTabInactive(false);
    setLogoutError('');
    setToken(result.token);
    setUser(result.user);
    setSessionError('');
    setLoading(false);
  }

  async function logout() {
    const session = active.current;
    if (!session || logoutPending.current) return;
    assertActiveTab();
    logoutPending.current = session;
    setLoggingOut(true);
    setLogoutError('');
    try {
      await logoutRequest(session.token);
      endSession(session.token);
    } catch (error) {
      if (logoutPending.current !== session) return;
      if (error.status === 401) endSession(session.token);
      else setLogoutError(`Could not confirm logout. ${error.message}`);
    } finally {
      if (logoutPending.current === session) {
        logoutPending.current = null;
        setLoggingOut(false);
      }
    }
  }

  function retrySession() {
    setSessionError('');
    setLoading(true);
    setAttempt(value => value + 1);
  }

  if (storageError) return <InactiveTab storageError />;
  if (tabInactive) return <InactiveTab onResume={() => tabConnection.current?.resume()} />;
  if (!tabReady) return null;

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        sessionError,
        login,
        logout,
        loggingOut,
        logoutError,
        returnToLogin: () => clearSession(active.current?.token),
        retrySession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
