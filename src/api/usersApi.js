import { adminRequest, requireList } from './adminRequest';


// 1. Get All Users
export async function listUsers(token, signal) {
  return requireList(
    await adminRequest('users', token, { signal })
  );
}

export function getUser(token, id, signal) {
  return adminRequest(`users/${id}`, token, { signal });
}


// 2. Prepare Employee Data
function employeePayload(values, creating) {
  const payload = {
    fullName: values.fullName.trim(),
    displayName: values.displayName?.trim() || values.fullName.trim(),
    email: values.email.trim(),
    position: values.position.trim(),
    departmentId: Number(values.departmentId),
    managerCode: values.managerCode || null
  };

  return creating
    ? {
        ...payload,
        employeeCode: values.employeeCode.trim()
      }
    : {
        ...payload,
        isActive: values.isActive
      };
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


// 5. Deactivate Employee
export function deactivateEmployee(token, id) {
  return adminRequest(`users/${id}`, token, {
    method: 'DELETE'
  });
}
