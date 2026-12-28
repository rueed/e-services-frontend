import BrandMark from './BrandMark';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { adminRequest, requireList } from '../api/adminRequest';
import { useAuth } from '../context/AuthContext';
import { isAdmin } from '../auth/access';
import Icon from './Icon';
import { HistoryDrawer } from '../pages/evaluations/HistoryDrawer';
import SettingsDrawer from '../pages/performance/SettingsDrawer';
import { listMyConfiguredServices } from '../api/servicePermissionsApi';
import Modal from './Modal';
import { ADMIN_LINKS } from './adminLinks';
import { SERVICES_CHANGED } from './servicesEvents';
import './directory.css';

// Main sidebar, shown on every page except Home (which has its own).
export default function DirectoryNav() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [services, setServices] = useState([]);
  const [configured, setConfigured] = useState([]);
  const [selectedService, setSelectedService] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false); // Performance settings (HR only)
  const denied = pathname.startsWith('/admin/') && !isAdmin(user);
  // Reload when an admin changes services, so a new one shows up right away.
  useEffect(() => {
    const reload = () => setReloadKey(value => value + 1);
    window.addEventListener(SERVICES_CHANGED, reload);
    return () => window.removeEventListener(SERVICES_CHANGED, reload);
  }, []);

  // Same sources as the Home page: built-in services and configured services.
  useEffect(() => {
    if (denied) return;
    const controller = new AbortController();
    adminRequest('services', { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setServices(requireList(data).map(item => item.name)); })
      .catch(() => { if (!controller.signal.aborted) setServices([]); });
    listMyConfiguredServices(controller.signal)
      .then(list => { if (!controller.signal.aborted) setConfigured(list); })
      .catch(() => { if (!controller.signal.aborted) setConfigured([]); });
    return () => controller.abort();
  }, [denied, reloadKey]);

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
      {/* same rules as the Performance tabs: managers review their team, admins (HR) see everyone */}
      {user.isManager && <NavLink to="/performance/my-team">My Team</NavLink>}
      {user.isManager && <NavLink to="/performance/team-evaluations">Team Evaluations</NavLink>}
      {isAdmin(user) && <NavLink to="/performance/employees">Employees</NavLink>}
      {isAdmin(user) && <button type="button" className={settingsOpen ? 'active' : undefined} onClick={() => setSettingsOpen(true)}>Settings</button>}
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
    {configured.map(service => <button type="button" key={service.name} onClick={() => setSelectedService(service.name)}>
      <Icon name="building" />{service.name}
    </button>)}
    {isAdmin(user) && <details open={pathname.startsWith('/admin')} className="directory-admin">
      <summary><Icon name="settings" />Administration<Icon name="down" size={18} /></summary>
      {ADMIN_LINKS.map(link => <NavLink key={link.to} to={link.to}><Icon name={link.icon} />{link.label}</NavLink>)}
    </details>}
    {historyOpen && <HistoryDrawer onClose={() => setHistoryOpen(false)} />}
    {settingsOpen && <SettingsDrawer onClose={() => setSettingsOpen(false)} />}
    {selectedService && <Modal title={selectedService} onClose={() => setSelectedService(null)}>
      <p>This service has been configured but is not available yet.</p>
    </Modal>}
  </nav>;
}
