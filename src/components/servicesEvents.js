// Tells the sidebars to reload the services list after an admin changes it
// (create, rename, delete, enable/disable, access), so a new service shows up
// in the app bar straight away.
export const SERVICES_CHANGED = 'hub:services-changed';

export function notifyServicesChanged() {
  // Only a hint for the sidebar: it must never break the save that called it.
  try {
    const target = globalThis.window;
    if (!target?.dispatchEvent) return;
    target.dispatchEvent(new target.Event(SERVICES_CHANGED));
  } catch {
    // ignore
  }
}
