export const types = ['Login Attempt', 'Login Success', 'Login Failed', 'Logout', 'Session Expired', 'Session Revoked', 'Service Opened', 'Access Denied'];
export const results = ['Attempt', 'Success', 'Failed', 'Denied'];
export const emptyFilters = { employee: '', activityType: '', serviceName: '', result: '', fromDate: '', toDate: '' };

export function resolveFilters(draft, users) {
  const { employee, ...filters } = draft;
  if (filters.fromDate && filters.toDate && filters.fromDate > filters.toDate) {
    throw new Error('From Date must be on or before To Date.');
  }
  const value = employee.trim().toLowerCase();
  if (!value) return filters;
  const byCode = users.find(user => user.employeeCode.toLowerCase() === value);
  if (byCode) return { ...filters, employeeCode: byCode.employeeCode };
  const matches = users.filter(user => user.fullName?.trim().toLowerCase() === value);
  if (matches.length > 1) throw new Error('Multiple employees have this name. Select an employee code.');
  if (!matches.length && (/\s/.test(value) || users.some(user => user.fullName?.toLowerCase().includes(value)))) {
    throw new Error('Select a matching employee or enter an exact employee code.');
  }
  return { ...filters, employeeCode: matches[0]?.employeeCode || employee.trim() };
}

const formatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Amman', month: 'short', day: 'numeric', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
});
export function localTime(value) {
  if (!value) return '—';
  // SQL DateTime can round-trip without a zone suffix. The API writes UTC.
  const date = new Date(/(Z|[+-]\d\d:\d\d)$/i.test(value) ? value : value + 'Z');
  return Number.isNaN(+date) ? '—' : formatter.format(date).replace(/(\d{4}), /, '$1 ');
}

export function safeText(value) {
  if (typeof value !== 'string') return '';
  if (/password|passcode|secret|token|authorization|bearer|\botp\b|\bjwt\b|api[_ -]?key|\b[\w-]{8,}\.[\w-]{8,}\.[\w-]+|\b\d{6}\b/i.test(value)) return '[Redacted]';
  return value.trim();
}

export function pageNumbers(current, total) {
  const pages = new Set([1, total]);
  for (let i = Math.max(1, current - 1); i <= Math.min(total, current + 1); i++) pages.add(i);
  if (total >= 3 && current === 1) pages.add(3);
  if (total >= 3 && current === total) pages.add(total - 2);
  return [...pages].sort((a,b) => a - b);
}
