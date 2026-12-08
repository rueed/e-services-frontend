import { adminRequest, requireList } from './adminRequest';

const path = employeeCode => `admin/service-permissions/${encodeURIComponent(employeeCode)}`;

export async function listServiceManagement(token, signal) {
  const data = await adminRequest('admin/service-permissions', token, { signal });
  return {
    services: requireList(data?.services),
    configuredServices: requireList(data?.configuredServices),
    catalogReady: data?.catalogReady === true,
    employees: requireList(data?.employees),
  };
}

export function createService(token, name) {
  return adminRequest('admin/service-permissions', token, { method: 'POST', body: { name } });
}

export function getServicePermissions(token, employeeCode, signal) {
  return adminRequest(path(employeeCode), token, { signal });
}

export function updateServicePermission(token, employeeCode, service, isAllowed) {
  return adminRequest(path(employeeCode), token, { method: 'PUT', body: { service, isAllowed } });
}
