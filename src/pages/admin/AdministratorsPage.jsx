import { useEffect, useState } from 'react';
import {
  changeAdministratorRole, changeAdministratorStatus, createAdministrator, listAdministrators,
} from '../../api/administratorsApi';
import { listDepartments } from '../../api/departmentsApi';
import Modal from '../../components/Modal';
import { useAuth } from '../../context/AuthContext';
import './admin.css';

const emptyForm = { fullName: '', email: '', employeeCode: '', departmentId: '', role: 'Admin' };
const roleLabels = { SuperAdmin: 'Super Admin', Admin: 'Admin', ServicesAdmin: 'Services Admin' };
const normalizeRole = value => Object.keys(roleLabels).find(role => role.toLowerCase() === value.replace(/\s/g, '').toLowerCase());

export default function AdministratorsPage() {
  const { token, logout } = useAuth();
  const [data, setData] = useState({ accounts: [], departments: [] });
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');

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
    setForm(account ? { ...emptyForm, role: roleLabels[account.role] } : emptyForm);
    setFormError('');
    setSuccess('');
  }

  function change(event) {
    const { name, value } = event.target;
    setForm(previous => ({ ...previous, [name]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || !editing) return;
    const { action, account } = editing;
    const role = normalizeRole(form.role);
    if (action !== 'status' && !role) {
      setFormError('Enter Admin, Super Admin, or Services Admin.');
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      if (action === 'create') {
        await createAdministrator(token, {
          fullName: form.fullName.trim(), email: form.email.trim(), employeeCode: form.employeeCode.trim(),
          departmentId: Number(form.departmentId), role,
        });
        setSuccess('Administrator created. They can set their password from the login page.');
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

  const modalTitle = editing?.action === 'create' ? 'Add Administrator'
    : editing?.action === 'role' ? 'Change Role'
      : editing?.account.isActive ? 'Deactivate Administrator' : 'Activate Administrator';

  return <>
    <div className="admin-heading">
      <h1>Admin Management</h1>
      <button className="btn" disabled={loading || !!error || !data.departments.length} onClick={() => open('create')}>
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
      <form className="admin-form" onSubmit={submit} aria-busy={busy}>
        {editing.action === 'create' && <>
          <div className="field"><label htmlFor="admin-full-name">Full name</label>
            <input className="input" id="admin-full-name" name="fullName" required maxLength={150} value={form.fullName} onChange={change} disabled={busy} />
          </div>
          <div className="field"><label htmlFor="admin-email">Email</label>
            <input className="input" id="admin-email" name="email" type="email" required maxLength={200} value={form.email} onChange={change} disabled={busy} />
          </div>
          <div className="field"><label htmlFor="admin-code">Employee code</label>
            <input className="input" id="admin-code" name="employeeCode" required maxLength={50} value={form.employeeCode} onChange={change} disabled={busy} />
          </div>
          <div className="field"><label htmlFor="admin-department">Department</label>
            <select className="input" id="admin-department" name="departmentId" required value={form.departmentId} onChange={change} disabled={busy}>
              <option value="">Select a department</option>
              {data.departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
          </div>
        </>}
        {editing.action === 'role' && <p>Change the role for <strong>{editing.account.fullName}</strong>.</p>}
        {editing.action !== 'status' && <div className="field"><label htmlFor="admin-role">Administrative role</label>
          <input className="input" id="admin-role" name="role" type="text" required
            value={form.role} onChange={change} disabled={busy} aria-describedby="admin-role-help" />
          <small id="admin-role-help" className="muted-text">Enter Admin, Super Admin, or Services Admin.</small>
        </div>}
        {editing.action === 'status' && <p>{editing.account.isActive ? 'Deactivate' : 'Activate'} <strong>{editing.account.fullName}</strong>?</p>}
        {formError && <p role="alert" className="error-text">{formError}</p>}
        <div className="admin-form-actions">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
          <button className="btn" disabled={busy || (editing.action === 'role' && editing.account.role === normalizeRole(form.role))}>
            {busy ? 'Saving…' : modalTitle}
          </button>
        </div>
      </form>
    </Modal>}
  </>;
}
