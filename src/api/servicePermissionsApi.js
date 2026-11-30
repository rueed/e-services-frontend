import { adminRequest } from './adminRequest';

const path = employeeCode => `admin/service-permissions/${encodeURIComponent(employeeCode)}`;

export function getServicePermissions(token, employeeCode, signal) {
  return adminRequest(path(employeeCode), token, { signal });
}

export function updateServicePermission(token, employeeCode, service, isAllowed) {
  return adminRequest(path(employeeCode), token, { method: 'PUT', body: { service, isAllowed } });
}
