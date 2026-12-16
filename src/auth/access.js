export function isAdmin(user) {
  return user?.role === 'Admin';
}

export function accountRoleLabel(user) {
  if (isAdmin(user)) return user.isManager ? 'Admin · Manager' : 'Admin';
  return user.isManager ? 'Manager' : 'Employee';
}
