import { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { serviceOpened } from '../api/activityLogApi';

const EntryContext = createContext(null);

// The parent persists while navigating between child pages of the same service.
export default function ServiceEntry({ name, children }) {
  const { token } = useAuth();
  const entered = useRef(null);
  const record = useCallback(() => {
    if (!token || !name || entered.current === name) return;
    entered.current = name;
    serviceOpened(token, name).catch(error => {
      // 401 is handled by the authenticated client. The backend audits a 403.
      if (error.status !== 401 && error.status !== 403) {
        console.warn('Service entry could not be recorded.');
      }
    });
  }, [token, name]);
  return <EntryContext.Provider value={record}>{children}</EntryContext.Provider>;
}

// Mount inside the route guards so a rejected deep link never counts as entry.
export function ServicePage({ children }) {
  const record = useContext(EntryContext);
  useEffect(() => { record(); }, [record]);
  return children;
}
