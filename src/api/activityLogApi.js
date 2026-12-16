import { adminRequest } from './adminRequest.js';

const endpoint = 'admin/activity-logs';
const fields = ['employeeCode', 'activityType', 'serviceName', 'result', 'fromDate', 'toDate'];

export function activityQuery(filters, page, pageSize = 25) {
  const params = new URLSearchParams();
  for (const field of fields) {
    const value = filters[field]?.trim();
    if (value) params.set(field, value);
  }
  if (page !== undefined) {
    params.set('page', Math.max(1, Math.trunc(page) || 1));
    params.set('pageSize', Math.min(100, Math.max(1, Math.trunc(pageSize) || 25)));
  }
  return params.size ? '?' + params : '';
}

export async function listActivities(token, filters, page, signal) {
  const data = await adminRequest(endpoint + activityQuery(filters, page), token, { signal });
  if (!Array.isArray(data?.records) || !data.records.every(row => row?.id != null && typeof row.activityType === 'string' && typeof row.result === 'string') ||
      ![data.currentPage, data.pageSize, data.totalRecords, data.totalPages].every(n => Number.isSafeInteger(n) && n >= 0) ||
      !data.currentPage || !data.pageSize || data.pageSize > 100) {
    throw new Error('Unexpected activity log response.');
  }
  return data;
}

export async function exportActivities(token, filters, signal) {
  const blob = await adminRequest(endpoint + '/export' + activityQuery(filters), token, {
    csv: true, signal: signal ?? AbortSignal.timeout(120000),
  });
  if (signal?.aborted) return;
  const link = document.createElement('a');
  link.download = 'activity-logs.csv';
  link.href = URL.createObjectURL(blob);
  try {
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
}

export function serviceOpened(token, serviceName) {
  return adminRequest('activity/service-opened', token, { method: 'POST', body: { serviceName } });
}
