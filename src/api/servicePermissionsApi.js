import { adminRequest, requireList } from './adminRequest';

const path = employeeCode => `admin/service-permissions/${encodeURIComponent(employeeCode)}`;

export async function listMyConfiguredServices(signal) {
  const data = await adminRequest('services/configured', { signal });
  const services = requireList(data?.services);
  if (!services.every(service => typeof service?.name === 'string' && service.status === 'Configured')) {
    throw new Error('The server returned unexpected configured service details.');
  }
  return services;
}

export async function listServiceManagement(signal) {
  const data = await adminRequest('admin/service-permissions', { signal });
  return {
    services: requireList(data?.services),
    configuredServices: requireList(data?.configuredServices),
    catalogReady: data?.catalogReady === true,
    employees: requireList(data?.employees),
  };
}

export function createService(name) {
  return adminRequest('admin/service-permissions', { method: 'POST', body: { name } });
}

export function getServicePermissions(employeeCode, signal) {
  return adminRequest(path(employeeCode), { signal });
}

export function updateServicePermission(employeeCode, service, isAllowed) {
  return adminRequest(path(employeeCode), { method: 'PUT', body: { service, isAllowed } });
}

export async function listServiceAvailability(signal) {
  const data = await adminRequest('admin/services', { signal });
  const services = requireList(data?.services);
  if (!services.every(item => typeof item?.name === 'string' && item.name.trim() && typeof item.isEnabled === 'boolean')) {
    throw new Error('The server returned invalid service statuses.');
  }
  return services;
}

export function updateServiceAvailability(serviceName, isEnabled) {
  return adminRequest('admin/services/availability', {
    method: 'PUT', body: { serviceName, isEnabled },
  });
}

export function updateServiceRestriction(serviceName, restricted) {
  return adminRequest('admin/services/restriction', {
    method: 'PUT', body: { serviceName, restricted },
  });
}

export function renameService(serviceId, displayName) {
  return adminRequest(`admin/services/${encodeURIComponent(serviceId)}/name`, {
    method: 'PUT', body: { displayName },
  });
}

export function deleteService(serviceId) {
  return adminRequest(`admin/services/${encodeURIComponent(serviceId)}`, { method: 'DELETE' });
}

// Get all deleted services
export async function listDeletedServices(signal) {
  const data = await adminRequest('admin/services/deleted', {
    signal
  });

  return requireList(data?.services);
}

// Restore a deleted service
export function restoreService(serviceId) {
  return adminRequest(
    `admin/services/${encodeURIComponent(serviceId)}/restore`,
    { method: 'PUT' }
  );
}
