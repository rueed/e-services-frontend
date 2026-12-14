import { useEffect, useRef, useState } from 'react';
import {
  assignAdministratorRole, changeAdministratorRole, changeAdministratorStatus, listAdministrators,
} from '../../api/administratorsApi';
import { listDepartments } from '../../api/departmentsApi';
import { listUsers } from '../../api/usersApi';
import Modal from '../../components/Modal';
import { useAuth } from '../../context/AuthContext';
import './admin.css';

const roleLabels = { SuperAdmin: 'Super Admin', Admin: 'Admin', ServicesAdmin: 'Services Admin' };
const normalizeRole = value => Object.keys(roleLabels).find(role => role.toLowerCase() === value.replace(/\s/g, '').toLowerCase());

function EmployeePicker({ token, logout, onSelect }) {
  const [query, setQuery] = useState('');
  const [employees, setEmployees] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    listUsers(token, signal).then(users => {
      if (!controller.signal.aborted) setEmployees(users.filter(user => user.role === 'Employee'));
    }).catch(failure => {
      if (controller.signal.aborted) return;
      if (failure.status === 401) logout();
      else setError(failure.message);
    });
    return () => controller.abort();
  }, [token, logout, attempt]);

  const search = query.trim().toLowerCase();
  const matches = employees?.filter(employee => [employee.fullName, employee.employeeCode]
    .some(value => value.toLowerCase().includes(search)));

  return <div className="admin-employee-picker">
    <div className="admin-employee-search">
      <label className="admin-sr" htmlFor="admin-employee-search">Search by name or employee code</label>
      <input className="input" id="admin-employee-search" type="search" autoFocus
        placeholder="Search by name or employee code"
        value={query} onChange={event => setQuery(event.target.value)} />
    </div>
    {error ? <div className="admin-picker-message" role="alert">{error} <button type="button" className="btn btn-secondary" onClick={() => {
      setError('');
      setAttempt(value => value + 1);
    }}>Try again</button></div> : !matches ? <p className="admin-picker-message" role="status">Loading employees…</p> : matches.length ? (
      <ul className="admin-employee-results">
        {matches.map(employee => <li key={employee.id}>
          <button type="button" className="admin-employee-option" onClick={() => onSelect(employee)}>
            <span className="admin-employee-name">{employee.fullName}</span>
            <span className="admin-employee-code">{employee.employeeCode}</span>
          </button>
        </li>)}
      </ul>
    ) : <p className="admin-picker-message" role="status">{search ? 'No employees match your search.' : 'No eligible employees found.'}</p>}
  </div>;
}

export default function AdministratorsPage() {
  const { token, logout } = useAuth();
  const [data, setData] = useState({ accounts: [], departments: [] });
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(null);
  const [roleInput, setRoleInput] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [pickingEmployee, setPickingEmployee] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const employeeButton = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError('');
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
        const [accounts, departments] = await Promise.all([
          listAdministrators(token, signal), listDepartments(token, signal),
        ]);
        if (!controller.signal.aborted) setData({ accounts, departments });
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure.status === 401) logout();
        else setError(failure.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [token, logout, revision]);

  function open(action, account) {
    setEditing({ action, account });
    setRoleInput(account ? roleLabels[account.role] : '');
    setSelectedEmployee(null);
    setPickingEmployee(false);
    setFormError('');
    setSuccess('');
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || !editing) return;
    const { action, account } = editing;
    if (action === 'create' && (!selectedEmployee || pickingEmployee)) return;
    const role = normalizeRole(roleInput);
    if (action !== 'status' && !role) {
      setFormError('Enter Admin, Super Admin, or Services Admin.');
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      if (action === 'create') {
        await assignAdministratorRole(token, selectedEmployee.id, role);
        setSuccess(`${roleLabels[role]} role assigned to ${selectedEmployee.fullName}.`);
      } else if (action === 'role') {
        await changeAdministratorRole(token, account.id, role);
        setSuccess('Administrator role updated.');
      } else {
        await changeAdministratorStatus(token, account.id, !account.isActive);
        setSuccess(account.isActive ? 'Administrator deactivated.' : 'Administrator activated.');
      }
      setEditing(null);
      setRevision(value => value + 1);
    } catch (failure) {
      if (failure.status === 401) logout();
      else setFormError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const isAdding = editing?.action === 'create';
  const modalTitle = isAdding ? (pickingEmployee ? 'Select Employee' : 'Add Administrator')
    : editing?.action === 'role' ? 'Change Role'
      : editing?.account.isActive ? 'Deactivate Administrator' : 'Activate Administrator';

  return <>
    <div className="admin-heading">
      <h1>Admin Management</h1>
      <button className="btn" disabled={loading || !!error} onClick={() => open('create')}>
        Add Administrator
      </button>
    </div>
    {success && <p className="admin-success" role="status">{success}</p>}
    {error && <div className="admin-error" role="alert">
      {error} <button className="btn btn-secondary" onClick={() => setRevision(value => value + 1)}>Try again</button>
    </div>}
    <section className="card admin-panel" aria-busy={loading}>
      {loading ? <p role="status">Loading administrators…</p> : !error && (
        data.accounts.length ? <div className="admin-table-wrap">
          <table>
            <thead><tr>{['Employee Code', 'Full Name', 'Email', 'Department', 'Role', 'Status', 'Actions'].map(label => (
              <th key={label} scope="col">{label}</th>
            ))}</tr></thead>
            <tbody>{data.accounts.map(account => <tr key={account.id}>
              <td>{account.employeeCode}</td>
              <td><strong>{account.fullName}</strong></td>
              <td>{account.email}</td>
              <td>{data.departments.find(department => department.id === account.departmentId)?.name ?? account.departmentId}</td>
              <td>{roleLabels[account.role]}</td>
              <td><span className={`admin-status ${account.isActive ? 'is-active' : ''}`}>
                {!account.isActive ? 'Inactive' : account.hasPassword ? 'Active' : 'Password setup pending'}
              </span></td>
              <td>{account.isProtected ? 'Initial Super Admin' : <div className="admin-row-actions">
                <button className="btn btn-secondary" onClick={() => open('role', account)}>
                  Change role<span className="admin-sr"> for {account.fullName}</span>
                </button>
                <button className={account.isActive ? 'admin-deactivate' : 'btn btn-secondary'} onClick={() => open('status', account)}>
                  {account.isActive ? 'Deactivate' : 'Activate'}<span className="admin-sr"> {account.fullName}</span>
                </button>
              </div>}</td>
            </tr>)}</tbody>
          </table>
        </div> : <p>No administrators found.</p>
      )}
    </section>
    {editing && <Modal title={modalTitle} onClose={() => setEditing(null)} busy={busy}>
      <form className={`admin-form${isAdding ? ' admin-assignment-form' : ''}`} onSubmit={submit} aria-busy={busy}>
        {isAdding && (pickingEmployee ? (
          <EmployeePicker token={token} logout={logout} onSelect={employee => {
            setSelectedEmployee(employee);
            setPickingEmployee(false);
            setFormError('');
          }} />
        ) : <div className="admin-assignment-employee">
          {selectedEmployee ? <>
            <div className="admin-selected-employee">
              <small>Employee</small>
              <strong>{selectedEmployee.fullName}</strong>
              <span className="admin-employee-code">{selectedEmployee.employeeCode}</span>
            </div>
            <button type="button" ref={employeeButton} className="admin-employee-change" disabled={busy}
              onClick={() => setPickingEmployee(true)}>Change</button>
          </> : <button type="button" ref={employeeButton} className="admin-employee-option admin-employee-trigger"
            onClick={() => setPickingEmployee(true)}>Select Employee</button>}
        </div>)}
        {editing.action === 'role' && <p>Change the role for <strong>{editing.account.fullName}</strong>.</p>}
        {editing.action !== 'status' && (!isAdding || (selectedEmployee && !pickingEmployee)) && <div className="field"><label htmlFor="admin-role">Administrative role</label>
          <input className="input" id="admin-role" name="role" type="text" required
            autoFocus={isAdding}
            value={roleInput} onChange={event => setRoleInput(event.target.value)}
            disabled={busy} aria-describedby="admin-role-help" />
          <small id="admin-role-help" className="muted-text">Enter Admin, Super Admin, or Services Admin.</small>
        </div>}
        {editing.action === 'status' && <p>{editing.account.isActive ? 'Deactivate' : 'Activate'} <strong>{editing.account.fullName}</strong>?</p>}
        {formError && !pickingEmployee && <p role="alert" className="error-text">{formError}</p>}
        <div className="admin-form-actions">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => {
            if (pickingEmployee) {
              setPickingEmployee(false);
              requestAnimationFrame(() => employeeButton.current?.focus());
            } else setEditing(null);
          }}>{pickingEmployee ? 'Back' : 'Cancel'}</button>
          {(!isAdding || (selectedEmployee && !pickingEmployee)) && <button className="btn" disabled={busy ||
            (editing.action === 'role' && editing.account.role === normalizeRole(roleInput))}>
            {busy ? 'Saving…' : isAdding ? 'Save' : modalTitle}
          </button>}
        </div>
      </form>
    </Modal>}
  </>;
}
