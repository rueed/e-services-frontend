import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getCurrentUser, loginRequest, logoutRequest } from '../api/authApi';
import { connectActiveTab } from '../auth/activeTab';
import { connectLogout, listenForUnauthorized, logoutApplies, SESSION_KEY, TOKEN_KEY, tokenExpiration } from '../auth/session';
import { AuthContext } from './AuthContext';

const HANDOFF_WAIT_MS = 1000;

function readSession() {
  try {
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    const metadata = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null');
    return { token, accountId: metadata?.accountId ?? null, establishedAt: metadata?.establishedAt ?? 0 };
  } catch {
    return null;
  }
}

function storeSession({ token, accountId, establishedAt }) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ accountId, establishedAt }));
    sessionStorage.setItem(TOKEN_KEY, token);
  } catch {
    throw new Error('Session storage is unavailable. Allow browser storage and try again.');
  }
}

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [initialSession] = useState(readSession);
  const active = useRef(initialSession);
  const [token, setToken] = useState(initialSession?.token ?? null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [tabReady, setTabReady] = useState(false);
  const [tabInactive, setTabInactive] = useState(false);

  const generation = useRef(0);
  const tabConnection = useRef(null);
  const logoutPending = useRef(null);
  const logoutConnection = useRef(null);
  const pendingMessages = useRef(new Map());
  const redirectInactiveTab = useEffectEvent(() => navigate('/login', { replace: true }));

  const clearSession = useCallback(expectedToken => {
    if (!expectedToken || active.current?.token !== expectedToken) return;
    generation.current += 1;
    active.current = null;
    logoutPending.current = null;
    pendingMessages.current.clear();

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

  const receiveLogout = useCallback(message => {
    const session = active.current;
    if (!session) return;
    if (session.accountId === null) {
      const pending = pendingMessages.current.get(message.accountId);
      if (!pending || pending.completedAt < message.completedAt) pendingMessages.current.set(message.accountId, message);
      return;
    }
    if (!logoutApplies(session, message)) return;
    if (session.establishedAt < message.startedAt) {
      clearSession(session.token);
      return;
    }
    // A login completed during the logout request. Let the server determine
    // whether it issued the token before or after revocation.
    getCurrentUser(session.token).catch(error => {
      if (error.status === 401 && active.current === session) clearSession(session.token);
    });
  }, [clearSession]);

  useEffect(() => {
    const connection = connectLogout(receiveLogout);
    logoutConnection.current = connection;
    const stopListening = listenForUnauthorized(clearSession);
    return () => {
      logoutConnection.current = null;
      connection.close();
      stopListening();
    };
  }, [clearSession, receiveLogout]);

  useEffect(() => {
    let timer;
    let awaitingSession = false;
    function finishStartup() {
      clearTimeout(timer);
      awaitingSession = false;
      setTabReady(true);
    }
    const connection = connectActiveTab({
      onDeactivate() {
        const session = active.current;
        if (session) clearSession(session.token);
        else {
          generation.current += 1;
          setLoading(false);
        }
        finishStartup();
        setTabInactive(true);
        redirectInactiveTab();
        return session;
      },
      onSession(session) {
        if (!awaitingSession || active.current) return;
        try {
          storeSession(session);
          active.current = session;
          setToken(session.token);
        } catch {
          // The login form will still be available if session storage is blocked.
        }
        finishStartup();
      },
    });
    tabConnection.current = connection;
    try {
      const canTransfer = connection.claim();
      awaitingSession = canTransfer && !active.current;
    } catch {
      // Login can report the storage error if the user tries again.
    }
    timer = setTimeout(finishStartup, awaitingSession ? HANDOFF_WAIT_MS : 0);
    return () => {
      clearTimeout(timer);
      tabConnection.current = null;
      connection.close();
    };
  }, [clearSession]);

  useEffect(() => {
    if (!tabReady) return;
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
        clearSession(session.token);
        return;
      }

      try {
        const signal = AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(15000),
        ]);

        const restoredUser = await getCurrentUser(session.token, signal);

        if (!controller.signal.aborted && version === generation.current && tabConnection.current?.isOwner()) {
          const accountId = String(restoredUser.id);
          active.current = { ...session, accountId };
          const message = pendingMessages.current.get(accountId);
          pendingMessages.current.clear();
          if (message) receiveLogout(message);
          if (version !== generation.current) return;
          setUser(restoredUser);
          setSessionError('');
        }
      } catch (error) {
        if (controller.signal.aborted || version !== generation.current) {
          return;
        }

        if (error.status === 401) {
          clearSession(session.token);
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
  }, [attempt, clearSession, receiveLogout, tabReady]);

  useEffect(() => {
    if (!token) return;
    const expiresAt = tokenExpiration(token);
    if (expiresAt === null) return;
    let timer;
    function checkExpiration() {
      clearTimeout(timer);
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) clearSession(token);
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
  }, [token, clearSession]);

  async function login(email, password) {
    const connection = tabConnection.current;
    const startedAsOwner = connection?.isOwner();
    const version = ++generation.current;
    const result = await loginRequest(email, password);

    if (!connection || version !== generation.current || connection !== tabConnection.current ||
        (startedAsOwner && !connection.isOwner())) {
      return;
    }

    if (!connection.isOwner()) connection.claim();
    const session = { token: result.token, accountId: String(result.user.id), establishedAt: Date.now() };
    storeSession(session);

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
    const startedAt = Date.now();
    logoutPending.current = session;
    setLoggingOut(true);
    setLogoutError('');
    try {
      await logoutRequest(session.token);
      const completedAt = Date.now();
      if (active.current === session) clearSession(session.token);
      if (session.accountId !== null) logoutConnection.current?.publish({ accountId: session.accountId, startedAt, completedAt });
    } catch (error) {
      if (logoutPending.current !== session) return;
      if (error.status === 401) clearSession(session.token);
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

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading: !tabReady || loading,
        sessionError,
        tabInactive,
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
