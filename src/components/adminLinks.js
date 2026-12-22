// One list for the Administration menu, used by both sidebars (Home and
// every other page), so the order and names never change between pages.
export const ADMIN_LINKS = [
  { to: '/admin/users', label: 'User Management', icon: 'users' },
  { to: '/admin/administrators', label: 'Admin Management', icon: 'employee' },
  { to: '/admin/departments', label: 'Departments', icon: 'building' },
  { to: '/admin/services', label: 'Service Management', icon: 'sliders' },
  { to: '/admin/activity-logs', label: 'Activity Log', icon: 'time' },
  { to: '/admin/email-logs', label: 'Email Log', icon: 'mail' },
];
