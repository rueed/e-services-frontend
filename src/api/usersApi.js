import { adminRequest, requireList } from './adminRequest.js';


// 1. Get All Users
export async function listUsers(signal) {
  return requireList(
    await adminRequest('users', { signal })
  );
}

// 2. Prepare Employee Data
function employeePayload(values, creating) {
  const payload = {
    fullName: values.fullName.trim(),
    displayName: values.displayName?.trim() || values.fullName.trim(),
    email: values.email.trim(),
    position: values.position.trim(),
    departmentId: Number(values.departmentId),
    managerCode: values.managerCode || null,
    role: values.role || null
  };

  return creating
    ? {
        ...payload,
        employeeCode: values.employeeCode.trim()
      }
    : payload;
}


// 3. Create New Employee
export function createEmployee(values) {
  return adminRequest('users', {
    method: 'POST',
    body: employeePayload(values, true)
  });
}


// 4. Update Existing Employee
export function updateEmployee(id, values) {
  return adminRequest(`users/${id}`, {
    method: 'PUT',
    body: employeePayload(values, false)
  });
}


export function setEmployeeStatus(id, isActive) {
  return adminRequest(`users/${id}/status`, {
    method: 'PUT',
    body: { isActive }
  });
}

export function deleteEmployee(id) {
  return adminRequest(`users/${id}`, { method: 'DELETE' });
}
