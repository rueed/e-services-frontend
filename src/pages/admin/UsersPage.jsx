import { lazy, Suspense, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { saveDepartment } from '../../api/departmentsApi';
import { createEmployee, deleteEmployee, setEmployeeStatus, updateEmployee } from '../../api/usersApi';
import { isAdmin } from '../../auth/access';
import Icon from '../../components/Icon';
import Modal from '../../components/Modal';
import { useAuth } from '../../context/AuthContext';
import useAdminData from './useAdminData';
import './admin.css';
import './employee-hierarchy.css';

const EmployeeHierarchy = lazy(() => import('./EmployeeHierarchy.jsx'));

const initial = { employeeCode: '', fullName: '', email: '', position: '', departmentId: '', managerCode: '', role: '' };
const columns = ['Employee Code', 'Full Name', 'Email', 'Position', 'Department', 'Reports to', 'Role', 'Status', 'Actions'];

export default function UsersPage() {
  const { users, departments, loading, error, reload, token } = useAdminData(true);
  const { user, returnToLogin } = useAuth();
  const navigate = useNavigate();
  const pending = useRef(false);
  const [view, setView] = useState('hierarchy');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(initial);
  const [confirmation, setConfirmation] = useState(null);
  const [newDepartment, setNewDepartment] = useState(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');

  const query = search.trim().toLowerCase();
  const filtered = users.filter(employee => `${employee.fullName} ${employee.email}`.toLowerCase().includes(query));
  const managers = users.filter(employee => employee.isActive && employee.id !== editing?.id);
  const creating = editing?.id == null;

  function openEditor(employee = {}) {
    setEditing(employee);
    setForm({ ...initial, ...employee, managerCode: employee.managerCode ?? '', role: isAdmin(employee) ? 'Admin' : '' });
    setFormError('');
  }

  function change(event) {
    const { name, value } = event.target;
    setForm(current => ({ ...current, [name]: value }));
  }

  function confirm(employee, action) {
    setConfirmation({ employee, action });
    setFormError('');
  }

  async function mutate(request, onSuccess, notFoundMessage) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFormError('');
    setSuccess('');
    try {
      await request();
      onSuccess();
    } catch (failure) {
      if (failure.status !== 401) setFormError(failure.status === 404 && notFoundMessage ? notFoundMessage : failure.message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function submitDepartment(event) {
    event.preventDefault();
    const name = newDepartment.trim();
    if (!name) {
      setFormError('Enter a department name.');
      return;
    }
    if (departments.some(item => item.name.trim().toLowerCase() === name.toLowerCase())) {
      setFormError('A department with this name already exists.');
      return;
    }
    mutate(() => saveDepartment(token, null, name), () => {
      setNewDepartment(null);
      setSuccess('Department created.');
      reload();
    });
  }

  function submitEmployee(event) {
    event.preventDefault();
    if (!form.fullName.trim() || !form.position.trim() || !form.email.trim() || !form.departmentId ||
        (creating && !form.employeeCode.trim())) {
      setFormError('Complete all required fields.');
      return;
    }
    if (users.some(employee => employee.id !== editing.id && employee.email.toLowerCase() === form.email.trim().toLowerCase())) {
      setFormError('This email address is already in use.');
      return;
    }
    mutate(
      () => creating ? createEmployee(token, form) : updateEmployee(token, editing.id, form),
      () => {
        if (editing.id === user.id && isAdmin(editing) && form.role === '') {
          returnToLogin();
          navigate('/login', { replace: true, state: { adminRoleRemoved: true } });
          return;
        }
        setEditing(null);
        setSuccess(creating ? 'Employee created.' : 'Employee updated.');
        reload();
      },
      'This employee could not be found.',
    );
  }

  function submitConfirmation(event) {
    event.preventDefault();
    const { employee, action } = confirmation;
    const deleting = action === 'Delete';
    const activating = action === 'Activate';
    mutate(
      () => deleting ? deleteEmployee(token, employee.id) : setEmployeeStatus(token, employee.id, activating),
      () => {
        if (employee.id === user.id && !activating) {
          returnToLogin();
          return;
        }
        setConfirmation(null);
        setSuccess(deleting ? 'Employee deleted.' : activating ? 'Employee activated.' : 'Employee deactivated.');
        reload();
      },
      'This employee could not be found.',
    );
  }

  const errorMessage = formError && <p role="alert" className="error-text">{formError}</p>;
  const viewSwitcher = <div className="hierarchy-view-switcher" role="group" aria-label="Employee view">
    <button type="button" className="btn btn-secondary" aria-pressed={view === 'table'} onClick={() => setView('table')}>
      <Icon name="table" size={18} /> Table View
    </button>
    <button type="button" className="btn btn-secondary" aria-pressed={view === 'hierarchy'} onClick={() => setView('hierarchy')}>
      <Icon name="hierarchy" size={18} /> Hierarchy View
    </button>
  </div>;
  return <>
    <div className="admin-heading">
      <div><p className="hub-eyebrow">ADMINISTRATION</p><h1>User Management</h1><p className="muted-text">Support your people, manage access, and keep team information up to date.</p></div>
      <div className="admin-heading-actions">
        <button className="btn btn-secondary" disabled={loading || !!error} onClick={() => { setNewDepartment(''); setFormError(''); }}>+ Add Department</button>
        <button className="btn" disabled={loading || !!error} onClick={() => openEditor()}>+ Add Employee</button>
      </div>
    </div>
    {success && <p className="admin-success" role="status">{success}</p>}
    {error && <div className="admin-error" role="alert">{error} <button className="btn btn-secondary" onClick={reload}>Try again</button></div>}
    <section className="card admin-panel users-panel" aria-busy={loading}>
      {view === 'hierarchy' ? (
        !error && (!loading || users.length)
          ? <Suspense fallback={<>{viewSwitcher}<p role="status">Loading hierarchy…</p></>}>
              <EmployeeHierarchy employees={users} departments={departments} switcher={viewSwitcher} onEdit={openEditor} />
            </Suspense>
          : <>{viewSwitcher}{loading && <p role="status">Loading employees…</p>}</>
      ) : <>
      <div className="admin-panel-heading">
        <h2>Users <span className="admin-count">{users.length}</span></h2>
        {viewSwitcher}
        <label className="admin-search">
          <span className="admin-sr">Search employees by name or email</span>
          <input className="input" type="search" placeholder="Search name or email…" value={search} onChange={event => setSearch(event.target.value)} />
        </label>
      </div>
      {loading ? <p role="status">Loading employees…</p> : !error && (filtered.length ? <div className="admin-table-wrap">
        <table>
          <thead><tr>{columns.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{filtered.map(employee => {
            const statusAction = employee.isActive ? 'Deactivate' : 'Activate';
            const department = departments.find(item => item.id === employee.departmentId);
            return <tr key={employee.id}>
              <td>{employee.employeeCode}</td>
              <td><strong>{employee.fullName}</strong></td>
              <td>{employee.email}</td>
              <td>{employee.position}</td>
              <td>{department?.name || 'Not assigned'}</td>
              <td>{employee.managerName || 'No Manager'}</td>
              <td>{isAdmin(employee) ? 'Admin' : '-'}</td>
              <td><span className={`admin-status ${employee.isActive ? 'is-active' : ''}`}>{employee.isActive ? 'Active' : 'Inactive'}</span></td>
              <td><div className="admin-row-actions">
                <button className="btn btn-secondary" onClick={() => openEditor(employee)}>Edit<span className="admin-sr"> {employee.fullName}</span></button>
                <button className="btn btn-secondary" onClick={() => confirm(employee, statusAction)}>{statusAction}<span className="admin-sr"> {employee.fullName}</span></button>
                <button className="btn btn-danger" onClick={() => confirm(employee, 'Delete')}>Delete<span className="admin-sr"> {employee.fullName}</span></button>
              </div></td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <div className="admin-empty">
        <h3>{query ? 'No matching employees' : 'No employees yet'}</h3>
        <p className="muted-text">{query ? 'Try a different name or email.' : 'Add your first employee account to get started.'}</p>
      </div>)}
      </>}
    </section>
    {newDepartment !== null && <Modal title="Add Department" onClose={() => setNewDepartment(null)} busy={busy}>
      <form className="admin-form add-department-form" onSubmit={submitDepartment} aria-busy={busy}>
        <div className="field">
          <label htmlFor="new-department-name">Department Name</label>
          <input autoFocus className="input" id="new-department-name" required value={newDepartment} onChange={event => setNewDepartment(event.target.value)} disabled={busy} />
        </div>
        {errorMessage}
        <div className="admin-form-actions">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setNewDepartment(null)}>Cancel</button>
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>}
    {editing && <Modal title={creating ? 'Add Employee' : 'Edit Employee'} onClose={() => setEditing(null)} busy={busy}>
      <form className="admin-form" onSubmit={submitEmployee} aria-busy={busy}>
        <div className="field"><label htmlFor="employeeCode">Employee code</label><input className="input" id="employeeCode" name="employeeCode" required maxLength={50} value={form.employeeCode} onChange={change} readOnly={!creating} disabled={busy} /></div>
        <div className="field"><label htmlFor="fullName">Full name</label><input autoFocus className="input" id="fullName" name="fullName" required maxLength={150} value={form.fullName} onChange={change} disabled={busy} /></div>
        <div className="field"><label htmlFor="position">Position / Job title</label><input className="input" id="position" name="position" required maxLength={150} value={form.position} onChange={change} disabled={busy} /></div>
        <div className="field"><label htmlFor="employee-email">Email address</label><input className="input" id="employee-email" name="email" type="email" required maxLength={200} value={form.email} onChange={change} disabled={busy} /></div>
        <div className="field">
          <label htmlFor="departmentId">Department</label>
          <select className="input" id="departmentId" name="departmentId" required value={form.departmentId} onChange={change} disabled={busy}>
            <option value="">Select department</option>
            {departments.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
          {!departments.length && <small className="muted-text">Add a department before creating employees.</small>}
        </div>
        <div className="field">
          <label htmlFor="managerCode">Reports to</label>
          <select className="input" id="managerCode" name="managerCode" value={form.managerCode} onChange={change} disabled={busy}>
            <option value="">No Manager</option>
            {form.managerCode && !managers.some(item => item.employeeCode === form.managerCode) &&
              <option value={form.managerCode} disabled>{editing.managerName || form.managerCode} (unavailable)</option>}
            {managers.map(item => <option value={item.employeeCode} key={item.id}>{item.fullName} ({item.employeeCode})</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="employee-role">Assign Role</label>
          <select className="input" id="employee-role" name="role" value={form.role} onChange={change} disabled={busy}>
            <option value="">No Role</option>
            <option value="Admin">Admin</option>
          </select>
        </div>
        {errorMessage}
        <div className="admin-form-actions">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
          <button className="btn" disabled={busy || !departments.length}>{busy ? 'Saving…' : creating ? 'Create Employee' : 'Save Changes'}</button>
        </div>
      </form>
    </Modal>}
    {confirmation && <Modal title={`${confirmation.action} Employee`} onClose={() => setConfirmation(null)} busy={busy}>
      <form className="admin-form" onSubmit={submitConfirmation} aria-busy={busy}>
        <p>{confirmation.action} <strong>{confirmation.employee.fullName}</strong>?</p>
        {confirmation.action === 'Delete' && <p>The employee will be removed from User Management. Their historical data will be preserved.</p>}
        {confirmation.action === 'Deactivate' && <p>They will no longer be able to log in. Their records will be retained.</p>}
        {errorMessage}
        <div className="admin-form-actions">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setConfirmation(null)}>Cancel</button>
          <button className={confirmation.action === 'Activate' ? 'btn' : 'btn btn-danger'} disabled={busy}>
            {busy ? 'Saving…' : `${confirmation.action} Employee`}
          </button>
        </div>
      </form>
    </Modal>}
  </>;
}
