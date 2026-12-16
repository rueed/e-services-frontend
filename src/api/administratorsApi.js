import { adminRequest, requireList } from './adminRequest.js';

export async function listAdministrators(token, signal) {
  return requireList(await adminRequest('admin/administrators', token, { signal }));
}
