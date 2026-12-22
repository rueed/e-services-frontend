import BrandMark from './BrandMark';
import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useMatch } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { accountRoleLabel, isAdmin } from '../auth/access';
import Icon from './Icon';
import Modal from './Modal';
import './app-layout.css';
import DirectoryNav from './DirectoryNav';
import ToastProvider from './feedback/ToastProvider';
import ErrorBoundary from './feedback/ErrorBoundary';

// the text in the browser tab for every page
const PAGE_TITLES = {
  '/': 'Home',
  '/performance': 'Dashboard · Performance',
  '/performance/objectives': 'Objectives · Performance',
  '/performance/evaluations': 'My Evaluations · Performance',
  '/performance/my-team': 'My Team · Performance',
  '/performance/team-evaluations': 'Team Evaluations · Performance',
  '/performance/employees': 'Employees · Performance',
  '/timesheet': 'My Tasks · Timesheet',
  '/timesheet/employees': 'Submitted Weeks · Timesheet',
  '/timesheet/add-task': 'Add Task · Timesheet',
  '/overtime': 'My Overtime · Overtime',
  '/overtime/returned-requests': 'My Submissions · Overtime',
  '/overtime/manager': 'Employees Overtime · Overtime',
  '/overtime/follow-up': 'Overtime Follow-up · Overtime',
  '/overtime/project-overtime-requests': 'Project Requests · Overtime',
  '/overtime/project-overtime-history': 'Approval History · Overtime',
  '/admin/users': 'User Management',
  '/admin/administrators': 'Admin Management',
  '/admin/services': 'Service Management',
  '/admin/departments': 'Departments',
  '/admin/activity-logs': 'Activity Log',
  '/admin/email-logs': 'Email Log',
};

export default function AppLayout() {
  const { user, logout, loggingOut, logoutError } = useAuth();

  const [account, setAccount] = useState(false);
  const { pathname } = useLocation();

  // new page: start at the top, and update the browser tab title
  useEffect(() => {
    window.scrollTo(0, 0);
    const title = PAGE_TITLES[pathname.replace(/\/$/, '') || '/'];
    document.title = title ? `${title} | E-Services` : 'E-Services';
  }, [pathname]);

  const details = useRef(null);
  const trigger = useRef(null);

  const page = useMatch('/admin/:page')?.params.page;
  const directory = Boolean(page) && isAdmin(user);
  const home = useMatch('/');
  // Home has its own sidebar (inside HomePage); every other page gets DirectoryNav.
  const sidebar = !home;
  const displayRole = home && isAdmin(user) && !user.isManager ? ' Admin' : accountRoleLabel(user);

  useEffect(() => {
    function outside(event) {
      if (!details.current?.contains(event.target)) {
        details.current?.removeAttribute('open');
      }
    }

    document.addEventListener('pointerdown', outside);

    return () => {
      document.removeEventListener('pointerdown', outside);
    };
  }, []);

  function close() {
    details.current?.removeAttribute('open');
  }

  return (
    <ToastProvider>
    <div className={home ? 'hub-app workspace' : directory ? 'hub-app has-sidebar directory' : 'hub-app has-sidebar'}>
      {sidebar && <DirectoryNav />}
      <header className="hub-header">
        <div className="hub-header-inner">

          {!sidebar && <Link className="hub-brand" to="/">
            {home ? <BrandMark /> : <span className="hub-brand-mark">E</span>}
            <span>E-Services<span className="hub-brand-light"></span></span>
          </Link>}

          {/* Header Actions */}
          <div className="hub-header-actions">

            <details
              className="hub-profile"
              ref={details}
              onKeyDown={event => {
                if (event.key === 'Escape') {
                  close();
                  trigger.current.focus();
                }
              }}
              onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) close();
              }}
            >
              <summary className="hub-user" ref={trigger}>
                <span className="hub-avatar" aria-hidden="true">
                  {user.fullName.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('')}
                </span>
                <span>
                  <strong>{user.displayName || user.fullName}</strong>
                  <small>{displayRole}</small>
                </span>
                <Icon name="down" size={18} />
              </summary>
              <div className="hub-dropdown">
                <button type="button" onClick={() => {
                  close();
                  trigger.current.focus();
                  setAccount(true);
                }}>My Account</button>
                <div className="hub-menu-divider" />
                <button type="button" disabled={loggingOut} onClick={() => {
                  close();
                  logout();
                }}>Logout</button>
              </div>
            </details>
          </div>
        </div>
      </header>

      {/* Main Page Content */}
      <main className="hub-main">
        {logoutError && <p className="error-text" role="alert">{logoutError}</p>}
        <ErrorBoundary resetKey={pathname}>
          <Outlet context={{ displayRole }} />
        </ErrorBoundary>
      </main>

      {/* Footer */}
      {!home && !directory && <footer className="hub-footer">
        E-Services

        <span>
          People. Progress. Possibility.
        </span>
      </footer>}

      {/* My Account Modal */}
      {account && (
        <Modal
          title="My Account"
          onClose={() => setAccount(false)}
        >
          <dl className="hub-account">
            <dt>
              Full name
            </dt>

            <dd>
              {user.fullName}
            </dd>

            <dt>Display name</dt>
            <dd>{user.displayName}</dd>
            <dt>Employee code</dt>
            <dd>{user.employeeCode}</dd>
            <dt>Position</dt>
            <dd>{user.position}</dd>
            <dt>Department ID</dt>
            <dd>{user.departmentId ?? 'Not assigned'}</dd>
            <dt>
              Email
            </dt>

            <dd>
              {user.email}
            </dd>

            <dt>
              Role
            </dt>

            <dd>
              {displayRole}
            </dd>
          </dl>

          <p className="muted-text">
            Contact your administrator to update
            your account details.
          </p>
        </Modal>
      )}
    </div>
    </ToastProvider>
  );
}
