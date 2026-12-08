import { adminRequest, requireList } from './adminRequest';

const endpoint = 'admin/administrators';

export async function listAdministrators(token, signal) {
  return requireList(await adminRequest(endpoint, token, { signal }));
}

export function createAdministrator(token, body) {
  return adminRequest(endpoint, token, { method: 'POST', body });
}

export function changeAdministratorRole(token, id, role) {
  return adminRequest(`${endpoint}/${id}/role`, token, { method: 'PUT', body: { role } });
}

export function changeAdministratorStatus(token, id, isActive) {
  return adminRequest(`${endpoint}/${id}/status`, token, { method: 'PUT', body: { isActive } });
}
