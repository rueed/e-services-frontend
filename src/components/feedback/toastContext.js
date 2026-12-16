import { createContext, useContext } from 'react';

// toast('Saved.') or toast('Could not save.', 'error') from any page inside <ToastProvider>
export const ToastContext = createContext(() => {});

export function useToast() {
  return useContext(ToastContext);
}
