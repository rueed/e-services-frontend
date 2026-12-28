import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Settings } from 'lucide-react';
import SettingsDrawer from './SettingsDrawer';
import { useAuth } from '../../context/AuthContext';
import { isAdmin } from '../../auth/access';
import './performance.css';
import './performance-theme.css';

// Wraps every Performance page with a small menu.
// Manager links show for users with direct reports (user.isManager).
// Admins also see the company-wide employee view, and Settings (a side drawer, not a page).
export default function PerformanceLayout() {
  const { user } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="perf">
      <nav className="perf-nav" aria-label="Performance">
        <NavLink end to="/performance">Dashboard</NavLink>
        <NavLink to="/performance/objectives">Objectives</NavLink>
        <NavLink to="/performance/evaluations">Evaluations</NavLink>
        {user.isManager && (
          <>
            <span className="perf-nav-divider" aria-hidden="true" />
            <NavLink to="/performance/my-team">My team</NavLink>
            <NavLink to="/performance/team-evaluations">Team Evaluations</NavLink>
          </>
        )}

        {isAdmin(user) && (
          <>
            <span className="perf-nav-divider" aria-hidden="true" />
            <NavLink to="/performance/employees">Employees</NavLink>
            <button
              type="button"
              className={`perf-nav-button${settingsOpen ? ' active' : ''}`}
              onClick={() => setSettingsOpen(true)}
            >
              <Settings size={15} /> Settings
            </button>
          </>
        )}
      </nav>

      <Outlet />
      {settingsOpen && <SettingsDrawer onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}
