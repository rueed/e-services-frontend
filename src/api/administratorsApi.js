import { adminRequest, requireList } from './adminRequest.js';

export async function listAdministrators(signal) {
  return requireList(await adminRequest('admin/administrators', { signal }));
}
