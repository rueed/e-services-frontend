export function isAdmin(user) {
  return user?.role === 'Admin';
}

export function canManageOvertimePeriods(user, departments) {
  if (isAdmin(user)) return true;
  if (user?.isManager !== true || user.departmentId == null) return false;
  const department = departments.find(item => item.id === user.departmentId);
  const name = department?.name?.trim().toLowerCase();
  return name === 'hr' || name === 'human resources';
}

export function accountRoleLabel(user) {
  if (isAdmin(user)) return user.isManager ? 'Admin · Manager' : 'Admin';
  return user.isManager ? 'Manager' : 'Employee';
}
