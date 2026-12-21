import { useCallback, useEffect, useRef, useState } from 'react';
import { bootstrapBrowserSessionGroup, getCurrentUser, loginRequest, logoutRequest } from '../api/authApi';
import {
  clearSelectedSessionId, connectSession, getSelectedSessionId, listenForUnauthorized,
  removeLegacyAuth, setSelectedSessionId, withSessionLock,
} from '../auth/session';
import { AuthContext } from './AuthContext';
import { clearKeptState } from '../hooks/useKeptState';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const current = useRef(null);
  const generation = useRef(0);
  const connection = useRef(null);
  const pending = useRef(false);

  const apply = useCallback(next => {
    generation.current++;
    if (next?.sessionId) setSelectedSessionId(next.sessionId);
    else clearSelectedSessionId();
    if (current.current?.sessionId !== next?.sessionId) {
      setLogoutError('');
      clearKeptState(); // nothing typed in one session shows in the next
    }
    current.current = next;
    setSession(next);
    setSessionError('');
    setLoading(false);
  }, []);

  const check = useCallback(async signal => {
    const version = ++generation.current;
    const sessionId = getSelectedSessionId();
    if (!sessionId) {
      if (version === generation.current) apply(null);
      return;
    }
    try {
      const result = await getCurrentUser(sessionId,
        signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : undefined);
      if (version === generation.current && getSelectedSessionId() === sessionId) apply(result);
    } catch (error) {
      if (signal?.aborted || version !== generation.current) return;
      const selected = getSelectedSessionId();
      if (selected !== sessionId) {
        if (!selected) apply(null);
        return;
      }
      if (error.status === 401) {
        clearSelectedSessionId(sessionId);
        apply(null);
      } else {
        setSessionError(error.message);
        setLoading(false);
      }
    }
  }, [apply]);

  const recheck = useCallback(() => withSessionLock('shared', () => check()), [check]);

  useEffect(() => {
    const controller = new AbortController();
    removeLegacyAuth();
    const channel = connectSession();
    connection.current = channel;
    const stopUnauthorized = listenForUnauthorized(requestSessionId => {
      const selected = getSelectedSessionId();
      if (requestSessionId !== selected) {
        if (!selected) apply(null);
        return;
      }
      if (!requestSessionId) apply(null);
      else recheck();
    });
    const resume = event => { if (event.persisted) recheck(); };
    window.addEventListener('pageshow', resume);
    withSessionLock('shared', () => !controller.signal.aborted && check(controller.signal));
    return () => {
      controller.abort();
      window.removeEventListener('pageshow', resume);
      stopUnauthorized();
      channel.close();
    };
  }, [apply, check, recheck]);

  function login(email, password) {
    return withSessionLock('exclusive', async () => {
      await bootstrapBrowserSessionGroup();
      const result = await loginRequest(email, password);
      apply(result);
    });
  }

  async function logout() {
    const sessionId = current.current?.sessionId;
    if (!sessionId || pending.current) return;
    pending.current = true;
    setLoggingOut(true);
    setLogoutError('');
    clearSelectedSessionId(sessionId);
    apply(null);
    try {
      await withSessionLock('exclusive', async () => {
        await logoutRequest(sessionId);
        connection.current?.publishLogout();
      });
    } catch (error) {
      setLogoutError(error.message);
    } finally {
      pending.current = false;
      setLoggingOut(false);
    }
  }

  return <AuthContext.Provider key={session?.sessionId ?? 'guest'} value={{
    user: session?.user ?? null, loading, sessionError, login, logout, loggingOut, logoutError,
    returnToLogin: () => apply(null),
    retrySession: () => { setLoading(true); recheck(); },
  }}>
    {children}
  </AuthContext.Provider>;
}
