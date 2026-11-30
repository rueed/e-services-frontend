import { adminRequest, requireList } from './adminRequest';
export async function listUsers(token, signal) { return requireList(await adminRequest('users', token, { signal })); }
export function getUser(token, id, signal) { return adminRequest(`users/${id}`, token, { signal }); }
function employeePayload(values, creating) {
  const fullName = values.fullName.trim();
  const payload = { fullName, displayName: fullName, email: values.email.trim(), position: values.position.trim(), departmentId: Number(values.departmentId), managerCode: values.managerCode || null };
  return creating ? { ...payload, employeeCode: values.employeeCode.trim(), password: values.password } : { ...payload, isActive: values.isActive };
}
export function createEmployee(token, values) { return adminRequest('users', token, { method: 'POST', body: employeePayload(values, true) }); }
export function updateEmployee(token, id, values) { return adminRequest(`users/${id}`, token, { method: 'PUT', body: employeePayload(values, false) }); }
export function deactivateEmployee(token, id) { return adminRequest(`users/${id}`, token, { method: 'DELETE' }); }
