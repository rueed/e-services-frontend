import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import './performance.css';
import './performance-theme.css';

export default function PerformanceLayout() {
  const { user } = useAuth();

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

        {user.role === 'Admin' && (
          <>
            <span className="perf-nav-divider" aria-hidden="true" />
            <NavLink to="/performance/employees">All employees</NavLink>
          </>
        )}
      </nav>

      <Outlet />
    </div>
  );
}