import BrandMark from './BrandMark';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { adminRequest, requireList } from '../api/adminRequest';
import { useAuth } from '../context/AuthContext';
import { isAdmin } from '../auth/access';
import Icon from './Icon';
import { HistoryDrawer } from '../pages/evaluations/HistoryDrawer';
import './directory.css';

// Main sidebar, shown on every page except Home (which has its own).
export default function DirectoryNav() {
  const { user, token } = useAuth();
  const { pathname } = useLocation();
  const [services, setServices] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const denied = pathname.startsWith('/admin/') && !isAdmin(user);
  useEffect(() => {
    if (denied) return;
    const controller = new AbortController();
    adminRequest('services', token, { signal: controller.signal })
      .then(data => setServices(requireList(data).map(item => item.name)))
      .catch(() => setServices([]));
    return () => controller.abort();
  }, [token, denied]);

  return <nav className="directory-nav" aria-label="Main navigation">
    <Link className="directory-brand" to="/">
      <BrandMark />E-Services
    </Link>
    <NavLink to="/" end><Icon name="home" />Dashboard</NavLink>
    {services.includes('Performance') && <details open={pathname.startsWith('/performance')}>
      <summary><Icon name="objectives" />Performance<Icon name="down" size={18} /></summary>
      <NavLink to="/performance" end>Dashboard</NavLink>
      <NavLink to="/performance/objectives">Objectives</NavLink>
      <NavLink to="/performance/evaluations">My Evaluations</NavLink>
      <button type="button" className={historyOpen ? 'active' : undefined} onClick={() => setHistoryOpen(true)}>My History</button>
    </details>}
    {services.includes('Timesheet') && <details open={pathname.startsWith('/timesheet')}>
      <summary><Icon name="calendar" />Timesheet<Icon name="down" size={18} /></summary>
      <NavLink to="/timesheet" end>My Tasks</NavLink>
      {user.isManager && <NavLink to="/timesheet/employees">Submitted Weeks</NavLink>}
      {user.isManager && <NavLink to="/timesheet/add-task">Add Task</NavLink>}
    </details>}
    {services.includes('Overtime') && <details open={pathname.startsWith('/overtime')}>
      <summary><Icon name="time" />Overtime<Icon name="down" size={18} /></summary>
      <NavLink to="/overtime" end>My Overtime</NavLink>
      <NavLink to="/overtime/returned-requests">My Submissions</NavLink>
      {user.isManager && <NavLink to="/overtime/manager">Employees Overtime</NavLink>}
      {user.isManager && <NavLink to="/overtime/follow-up">Overtime Follow-up</NavLink>}
      {user.isProjectManager === true && <NavLink to="/overtime/project-overtime-requests">Project Requests</NavLink>}
      {user.isProjectManager === true && <NavLink to="/overtime/project-overtime-history">Approval History</NavLink>}
    </details>}
    {isAdmin(user) && <details open={pathname.startsWith('/admin')} className="directory-admin">
      <summary><Icon name="settings" />Administration<Icon name="down" size={18} /></summary>
      <NavLink to="/admin/users"><Icon name="employee" />User Management</NavLink>
      <NavLink to="/admin/administrators"><Icon name="employee" />Admin Management</NavLink>
      <NavLink to="/admin/services"><Icon name="sliders" />Service Management</NavLink>
      <NavLink to="/admin/departments"><Icon name="building" />Departments</NavLink>
      <NavLink to="/admin/activity-logs"><Icon name="time" />Activity Log</NavLink>
    </details>}
    {historyOpen && <HistoryDrawer onClose={() => setHistoryOpen(false)} />}
  </nav>;
}
