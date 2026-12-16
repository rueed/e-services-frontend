import { adminRequest, requireList } from './adminRequest.js';


// 1. Get All Users
export async function listUsers(token, signal) {
  return requireList(
    await adminRequest('users', token, { signal })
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
export function createEmployee(token, values) {
  return adminRequest('users', token, {
    method: 'POST',
    body: employeePayload(values, true)
  });
}


// 4. Update Existing Employee
export function updateEmployee(token, id, values) {
  return adminRequest(`users/${id}`, token, {
    method: 'PUT',
    body: employeePayload(values, false)
  });
}


export function setEmployeeStatus(token, id, isActive) {
  return adminRequest(`users/${id}/status`, token, {
    method: 'PUT',
    body: { isActive }
  });
}

export function deleteEmployee(token, id) {
  return adminRequest(`users/${id}`, token, { method: 'DELETE' });
}
