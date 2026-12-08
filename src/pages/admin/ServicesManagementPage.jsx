import { useEffect, useState } from 'react';
import { createService, listServiceManagement, updateServicePermission } from '../../api/servicePermissionsApi';
import Modal from '../../components/Modal';
import { useAuth } from '../../context/AuthContext';
import './admin.css';

export default function ServicesManagementPage() {
  const { token, logout } = useAuth();
  const [data, setData] = useState(null);
  const [service, setService] = useState('');
  const [changes, setChanges] = useState(new Map());
  const [search, setSearch] = useState('');
  const [accessFilter, setAccessFilter] = useState('all');
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [success, setSuccess] = useState('');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    listServiceManagement(token, signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setData(result);
        setService(result.services[0] ?? '');
      })
      .catch(failure => {
        if (controller.signal.aborted) return;
        if (failure.status === 401) logout();
        else setLoadError(failure.message);
      });
    return () => controller.abort();
  }, [token, revision, logout]);

  const isConfigured = data?.configuredServices.includes(service);
  const hasAccess = employee => employee.allowedServices.includes(service);
  const query = search.trim().toLowerCase();
  const employees = data?.employees.filter(employee => {
    const matches = employee.fullName.toLowerCase().includes(query) || employee.employeeCode.toLowerCase().includes(query);
    return matches && (accessFilter === 'all' || hasAccess(employee) === (accessFilter === 'allowed'));
  });

  function selectService(value) {
    setService(value);
    setSaveError('');
    setSuccess('');
  }

  function changeAccess(employee, isAllowed) {
    setChanges(previous => {
      const next = new Map(previous);
      if (hasAccess(employee) === isAllowed) next.delete(employee.employeeCode);
      else next.set(employee.employeeCode, isAllowed);
      return next;
    });
    setSaveError('');
    setSuccess('');
  }

  async function submitService(event) {
    event.preventDefault();
    if (creating || !data?.catalogReady) return;
    const name = newName.trim();
    if (!name) {
      setCreateError('Enter a service name.');
      return;
    }
    setCreating(true);
    setCreateError('');
    try {
      const created = await createService(token, name);
      setData(previous => ({
        ...previous,
        services: [...previous.services, created.name],
        configuredServices: [...previous.configuredServices, created.name],
      }));
      setService(created.name);
      setSearch('');
      setAccessFilter('all');
      setAdding(false);
      setSuccess(`${created.name} was added to the service catalog.`);
    } catch (failure) {
      if (failure.status === 401) logout();
      else setCreateError(failure.message);
    } finally {
      setCreating(false);
    }
  }

  async function saveAccess(event) {
    event.preventDefault();
    if (saving || changes.size === 0) return;
    setSaving(true);
    setSaveError('');
    setSuccess('');
    const saved = new Map();
    const failed = [];

    try {
      for (const [employeeCode, isAllowed] of changes) {
        try {
          await updateServicePermission(token, employeeCode, service, isAllowed);
          saved.set(employeeCode, isAllowed);
        } catch (failure) {
          if (failure.status === 401) {
            logout();
            return;
          }
          failed.push(failure.message);
        }
      }

      setData(previous => ({
        ...previous,
        employees: previous.employees.map(employee => {
          if (!saved.has(employee.employeeCode)) return employee;
          const allowedServices = employee.allowedServices.filter(name => name !== service);
          if (saved.get(employee.employeeCode)) allowedServices.push(service);
          return { ...employee, allowedServices };
        }),
      }));
      setChanges(new Map([...changes].filter(([employeeCode]) => !saved.has(employeeCode))));
      if (saved.size) setSuccess(`${service} access saved for ${saved.size} employee(s).`);
      if (failed.length) setSaveError(`Could not save ${failed.length} change(s). ${failed[0]} The changes are still selected so you can retry.`);
    } finally {
      setSaving(false);
    }
  }

  return <>
    <div className="admin-heading">
      <h1>Admin Services</h1>
      <button className="btn" disabled={!data || saving || changes.size > 0} onClick={() => {
        setNewName('');
        setCreateError('');
        setSuccess('');
        setAdding(true);
      }}>+ Add Service</button>
    </div>
    {loadError && <div className="admin-error" role="alert">
      {loadError} <button className="btn btn-secondary" onClick={() => {
        setLoadError('');
        setRevision(value => value + 1);
      }}>Try again</button>
    </div>}
    {success && <p className="admin-success" role="status">{success}</p>}
    {saveError && <p className="admin-error" role="alert">{saveError}</p>}
    <section className="card admin-panel" aria-busy={saving || (!data && !loadError)}>
      {!data && !loadError && <p role="status">Loading service access…</p>}
      {data && <form onSubmit={saveAccess}>
        <p className="muted-text">{isConfigured
          ? 'Configured · Not yet operational. Employee access can be set now and this service has no module yet.'
          : 'These permissions control employee submissions. Manager approvals are separate.'}</p>
        <div className="admin-panel-heading">
          <div className="field">
            <label htmlFor="admin-service">Service</label>
            <select id="admin-service" className="input" value={service} disabled={changes.size > 0 || saving}
              onChange={event => selectService(event.target.value)}>
              {data.services.map(name => <option key={name} value={name}>
                {data.configuredServices.includes(name) ? `${name} (configured)` : name}
              </option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="employee-access">Current access</label>
            <select id="employee-access" className="input" value={accessFilter} onChange={event => setAccessFilter(event.target.value)}>
              <option value="all">All employees</option>
              <option value="allowed">Has access</option>
              <option value="denied">No access</option>
            </select>
          </div>
          <label className="admin-search">
            <span className="admin-sr">Search by name or employee code</span>
            <input className="input" type="search" placeholder="Search name or employee code" value={search}
              onChange={event => setSearch(event.target.value)} />
          </label>
        </div>
        {employees.length ? <div className="admin-table-wrap"><table>
          <thead><tr>{['Employee Code', 'Full Name', 'Position', 'Status', 'Current Access', 'Allow Access'].map(label =>
            <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{employees.map(employee => <tr key={employee.employeeCode}>
            <td>{employee.employeeCode}</td><td><strong>{employee.fullName}</strong></td><td>{employee.position}</td>
            <td>{employee.isActive ? 'Active' : 'Inactive'}</td>
            <td>{hasAccess(employee) ? 'Allowed' : 'Not allowed'}</td>
            <td><input type="checkbox" aria-label={`Allow ${service} access for ${employee.fullName}`}
              checked={changes.get(employee.employeeCode) ?? hasAccess(employee)} disabled={saving}
              onChange={event => changeAccess(employee, event.target.checked)} /></td>
          </tr>)}</tbody>
        </table></div> : <p>No matching employees.</p>}
        <div className="admin-form-actions">
          <button type="button" className="btn btn-secondary" disabled={saving || !changes.size} onClick={() => {
            setChanges(new Map());
            setSaveError('');
          }}>Discard Changes</button>
          <button className="btn" disabled={saving || !changes.size}>
            {saving ? 'Saving…' : changes.size ? `Save Changes (${changes.size})` : 'Save Changes'}
          </button>
        </div>
      </form>}
    </section>
    {adding && <Modal title="Add Service" busy={creating} onClose={() => setAdding(false)}>
      <form className="admin-form" onSubmit={submitService} aria-busy={creating}>
        <div className="field">
          <label htmlFor="new-service-name">Service name</label>
          <input id="new-service-name" className="input" required maxLength={100} value={newName}
            disabled={creating || !data?.catalogReady} onChange={event => setNewName(event.target.value)} />
        </div>
        {!data?.catalogReady && <p className="admin-error" role="alert">The SQL service catalog must be provisioned before services can be added.</p>}
        {createError && <p className="admin-error" role="alert">{createError}</p>}
        <div className="admin-form-actions">
          <button type="button" className="btn btn-secondary" disabled={creating} onClick={() => setAdding(false)}>Cancel</button>
          <button className="btn" disabled={creating || !data?.catalogReady}>{creating ? 'Saving…' : 'Add Service'}</button>
        </div>
      </form>
    </Modal>}
  </>;
}
