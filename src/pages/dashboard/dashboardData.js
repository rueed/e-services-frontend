import { CHART_COLORS as C } from './chartTheme';

// Shared data and small helpers for the three dashboards.

// Objective status values come from the backend as text (see ObjectiveStatus).
export const STATUSES = [
  { key: 'Draft', name: 'Draft', color: C.neutral },
  { key: 'PendingApproval', name: 'Pending', color: C.pending },
  { key: 'Approved', name: 'Approved', color: C.approved },
  { key: 'Rejected', name: 'Rejected', color: C.rejected },
];

export const BADGE = {
  Draft: 'badge',
  PendingApproval: 'badge badge-warning',
  Approved: 'badge badge-success',
  Rejected: 'badge badge-danger',
};

export function statusName(key) {
  return STATUSES.find((s) => s.key === key)?.name || key;
}

// how many objectives have each status: [{ key, name, color, value }]
export function byStatus(list) {
  return STATUSES.map((s) => ({
    ...s,
    value: list.filter((o) => o.status === s.key).length,
  }));
}

// ---------- one status per PERSON (manager and HR dashboards) ----------
export const PERSON_STATUSES = [
  { key: 'NotSubmitted', name: 'Not submitted', color: C.neutral },
  { key: 'PendingApproval', name: 'Pending', color: C.pending },
  { key: 'Approved', name: 'Approved', color: C.approved },
  { key: 'Rejected', name: 'Rejected', color: C.rejected },
];

export const PERSON_BADGE = {
  NotSubmitted: 'badge',
  PendingApproval: 'badge badge-warning',
  Approved: 'badge badge-success',
  Rejected: 'badge badge-danger',
};

export function personStatusName(key) {
  return PERSON_STATUSES.find((s) => s.key === key)?.name || key;
}

// The objectives passed here must NOT include drafts.
// Rejected wins, then Pending, then Approved (same rule as the objectives page).
export function personStatus(objectives) {
  if (objectives.length === 0) return 'NotSubmitted';
  if (objectives.some((o) => o.status === 'Rejected')) return 'Rejected';
  if (objectives.some((o) => o.status === 'PendingApproval')) return 'PendingApproval';
  return 'Approved';
}

// how many people have each status: [{ key, name, color, value }]
export function countPeople(statuses) {
  return PERSON_STATUSES.map((s) => ({
    ...s,
    value: statuses.filter((x) => x === s.key).length,
  }));
}

// Which version of their objectives a person is on (1 = first set, 2+ = revised).
// The API only sends the current set, so the highest version in the list is it.
export function versionOf(list) {
  return list.reduce((max, o) => Math.max(max, o.version ?? 1), 0);
}
