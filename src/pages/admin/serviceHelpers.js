export const serviceIdOf = service => service?.serviceId ?? service?.name;
export const accessFor = (employee, serviceId) => employee.services?.find(item => serviceIdOf(item) === serviceId);
export const protectedService = serviceId => ['performance', 'timesheet'].includes(serviceId?.toLowerCase());
export const validDisplayName = displayName => displayName.length > 0 && displayName.length <= 100 &&
  displayName === displayName.trim() && /^[\p{L}\p{N} .&()_-]+$/u.test(displayName);

export const cardStatus = service => !service.isEnabled ? 'Disabled' : service.restricted ? 'Restricted' : 'Open to everyone';
