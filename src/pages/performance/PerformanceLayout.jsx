import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { isAdmin } from '../../auth/access';
import './performance.css';
import './performance-theme.css';

// Wraps every Performance page with a small menu.
// Manager links show for users with direct reports (user.isManager).
// Admins also see the company-wide employee view.
//
// NOTE: the Evaluation feature (My Evaluations / Team Evaluations) is paused
// for this phase. The pages and components still exist — just not linked here.
export default function PerformanceLayout() {
  const { user } = useAuth();

  return (
    <div className="perf">
      <nav className="perf-nav" aria-label="Performance">
        <NavLink end to="/performance">Dashboard</NavLink>
        <NavLink to="/performance/objectives">Objectives</NavLink>
        {/* <NavLink to="/performance/evaluations">My Evaluations</NavLink> */}

        {user.isManager && (
          <>
            <span className="perf-nav-divider" aria-hidden="true" />
            <NavLink to="/performance/my-team">My team</NavLink>
            {/* <NavLink to="/performance/team-evaluations">Team Evaluations</NavLink> */}
          </>
        )}

        {isAdmin(user) && (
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
