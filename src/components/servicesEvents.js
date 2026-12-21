// Tells the sidebars to reload the services list after an admin changes it
// (create, rename, delete, enable/disable, access), so a new service shows up
// in the app bar straight away.
export const SERVICES_CHANGED = 'hub:services-changed';

export function notifyServicesChanged() {
  window.dispatchEvent(new Event(SERVICES_CHANGED));
}
