import { useEffect, useState } from 'react';

// What the user typed or picked on a page, kept while they move between pages.
// It lives only in memory: a reload or a new login starts clean (AuthProvider clears it).
const kept = new Map();

export function clearKeptState() {
  kept.clear();
}

export function readKept(key, initial) {
  if (kept.has(key)) return kept.get(key);
  return typeof initial === 'function' ? initial() : initial;
}

// writeKept(key, undefined) forgets the value, so the page starts fresh next time
export function writeKept(key, value) {
  if (value === undefined) kept.delete(key);
  else kept.set(key, value);
}

// useState that remembers its last value under `key` after the page unmounts.
// `restore` can adjust a kept value when the page comes back (for example to drop a busy flag).
export function useKeptState(key, initial, restore) {
  const [value, setValue] = useState(() => {
    if (!kept.has(key) || !restore) return readKept(key, initial);
    return restore(kept.get(key));
  });
  useEffect(() => { kept.set(key, value); }, [key, value]);
  return [value, setValue];
}
