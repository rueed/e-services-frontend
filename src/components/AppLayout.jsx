import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Icon from './Icon';
import Modal from './Modal';
import './app-layout.css';

export default function AppLayout() {
  const { user, logout } = useAuth();

  const [account, setAccount] = useState(false);

  const details = useRef(null);
  const trigger = useRef(null);

  // Display role based on backend user information
  const displayRole =
    user.role === 'SuperAdmin' ? 'Super Admin' : user.role === 'ServicesAdmin' ? 'Services Admin' : user.role === 'Admin'
      ? 'Admin'
      : user.isManager
        ? 'Manager'
        : 'Employee';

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
    <div className="hub-app">
      <header className="hub-header">
        <div className="hub-header-inner">

          {/* Logo */}
          <Link className="hub-brand" to="/">
            <span className="hub-brand-mark">P</span>
            <span>E-Services<span className="hub-brand-light"></span></span>
          </Link>

          {/* Header Actions */}
          <div className="hub-header-actions">

            {/* Current User */}
            <div className="hub-user">
              <span
                className="hub-avatar"
                aria-hidden="true"
              >
                {user.fullName
                  .split(/\s+/)
                  .map((word) => word[0])
                  .slice(0, 2)
                  .join('')}
              </span>

              <span>
                <strong>
                  {user.displayName || user.fullName}
                </strong>

                <small>
                  {displayRole}
                </small>
              </span>
            </div>

            {/* Settings */}
            <details
              className="hub-settings"
              ref={details}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  close();
                  trigger.current?.focus();
                }
              }}
            >
              <summary
                ref={trigger}
                aria-label="Settings"
              >
                <Icon name="settings" />

                <span className="hub-settings-label">
                  Settings
                </span>
              </summary>

              <nav
                className="hub-dropdown"
                aria-label="Settings"
              >
                <p className="hub-menu-label">
                  YOUR WORKSPACE
                </p>

                <button
                  onClick={() => {
                    close();
                    setAccount(true);
                  }}
                >
                  My Account
                </button>

                {/* Admin-only navigation */}
                {['Admin', 'SuperAdmin', 'ServicesAdmin'].includes(user.role) && (
                  <>
                    <p className="hub-menu-label">
                      ADMINISTRATION
                    </p>

                    {user.role !== 'ServicesAdmin' && <>
                    <NavLink
                      to="/admin/users"
                      onClick={close}
                    >
                      User Management
                    </NavLink>

                    <NavLink
                      to="/admin/departments"
                      onClick={close}
                    >
                      Department Management
                    </NavLink>
                    </>}
                    {['SuperAdmin', 'ServicesAdmin'].includes(user.role) && (
                      <NavLink to="/admin/services" onClick={close}>Admin Services</NavLink>
                    )}
                    {user.role === 'SuperAdmin' && (
                      <NavLink to="/admin/administrators" onClick={close}>Admin Management</NavLink>
                    )}
                  </>
                )}

                <div className="hub-menu-divider" />

                <button onClick={logout}>
                  Logout
                </button>
              </nav>
            </details>

            {/* Logout Button */}
            <button
              className="btn btn-secondary hub-logout"
              onClick={logout}
            >
              Logout
            </button>

          </div>
        </div>
      </header>

      {/* Main Page Content */}
      <main className="hub-main">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="hub-footer">
        E-Services

        <span>
          People. Progress. Possibility.
        </span>
      </footer>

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
  );
}
