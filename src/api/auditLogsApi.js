import { adminRequest } from './adminRequest.js';

const endpoint = 'admin/audit-logs';
export const auditActions = [
  'Employee Created', 'Employee Updated', 'Employee Deleted', 'Employee Activated', 'Employee Deactivated',
  'Role Assigned', 'Role Removed', 'Manager Changed', 'Department Changed', 'Service Created', 'Service Renamed',
  'Service Deleted', 'Service Restricted', 'Service Unrestricted', 'Service Enabled', 'Service Disabled',
  'Employee Access Granted', 'Employee Access Revoked', 'Department Created', 'Department Updated',
];
const entityTypes = new Set(['Employee', 'Service', 'Department']);

export function auditQuery(filters = {}) {
  const params = new URLSearchParams();
  const page = Math.max(1, Math.trunc(Number(filters.page) || 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(Number(filters.pageSize) || 25)));
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  const search = typeof filters.search === 'string' ? filters.search.trim().slice(0, 200) : '';
  if (search) params.set('search', search);
  if (auditActions.includes(filters.action)) params.set('action', filters.action);
  if (entityTypes.has(filters.entityType)) params.set('entityType', filters.entityType);
  for (const field of ['fromDate', 'toDate']) if (/^\d{4}-\d{2}-\d{2}$/.test(filters[field] || '')) params.set(field, filters[field]);
  return '?' + params.toString();
}

function isItem(item) {
  return item && (typeof item.id === 'string' || Number.isSafeInteger(item.id)) &&
    typeof item.performedByName === 'string' && typeof item.action === 'string' &&
    typeof item.entityType === 'string' && typeof item.occurredAt === 'string';
}

export async function listAuditLogs(filters = {}, signal) {
  const data = await adminRequest(endpoint + auditQuery(filters), { signal });
  if (!Array.isArray(data?.items) || !data.items.every(isItem) ||
      ![data.page, data.pageSize, data.totalCount].every(value => Number.isSafeInteger(value) && value >= 0) ||
      data.page < 1 || data.pageSize < 1 || data.pageSize > 100) throw new Error('Unexpected audit log response.');
  return data;
}

export async function getAuditLog(id, signal) {
  if (!/^(\d+)$/.test(String(id))) throw new Error('Invalid audit record ID.');
  const data = await adminRequest(`${endpoint}/${encodeURIComponent(id)}`, { signal });
  if (!isItem(data)) throw new Error('Unexpected audit record response.');
  return data;
}
