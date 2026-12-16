import BrandMark from './BrandMark';
import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { adminRequest, requireList } from '../api/adminRequest';
import { useAuth } from '../context/AuthContext';
import Icon from './Icon';
import './directory.css';

export default function DirectoryNav() {
  const { user, token } = useAuth();
  const [services, setServices] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    adminRequest('services', token, { signal: controller.signal })
      .then(data => setServices(requireList(data).map(item => item.name)))
      .catch(() => setServices([]));
    return () => controller.abort();
  }, [token]);

  return <nav className="directory-nav" aria-label="Main navigation">
    <Link className="directory-brand" to="/">
      <BrandMark />E-Services
    </Link>
    <NavLink to="/"><Icon name="home" />Dashboard</NavLink>
    {services.includes('Performance') && <details>
      <summary><Icon name="objectives" />Performance<Icon name="down" size={18} /></summary>
      <NavLink to="/performance">Dashboard</NavLink>
      <NavLink to="/performance/objectives">Objectives</NavLink>
      <NavLink to="/performance/evaluations">My Evaluations</NavLink>
    </details>}
    {services.includes('Timesheet') && <details>
      <summary><Icon name="calendar" />Timesheet<Icon name="down" size={18} /></summary>
      <NavLink to="/timesheet">My Tasks</NavLink>
      {user.isManager && <NavLink to="/timesheet/employees">Submitted Weeks</NavLink>}
    </details>}
    <details open className="directory-admin">
      <summary><Icon name="settings" />Administration<Icon name="down" size={18} /></summary>
      <NavLink to="/admin/users"><Icon name="employee" />User Management</NavLink>
      <NavLink to="/admin/administrators"><Icon name="employee" />Admin Management</NavLink>
      <NavLink to="/admin/services"><Icon name="sliders" />Service Management</NavLink>
      <NavLink to="/admin/departments"><Icon name="building" />Departments</NavLink>
      <NavLink to="/admin/activity-logs"><Icon name="time" />Activity Log</NavLink>
    </details>
  </nav>;
}
