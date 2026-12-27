import { adminRequest, requireList } from "./adminRequest";


export async function listDepartments(signal) {
  return requireList(await adminRequest("departments", { signal }));
}
export function saveDepartment(id, name) {
  return adminRequest(id == null ? "departments" : `departments/${id}`, {
    method: id == null ? "POST" : "PUT",
    body: { name: name.trim() },
  });
}
