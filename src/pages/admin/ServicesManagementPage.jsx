import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon';
import './services-management.css';
import { listServiceAvailability, updateServiceAvailability, createService, listServiceManagement, updateServicePermission } from '../../api/servicePermissionsApi';
import Modal from '../../components/Modal';
import { useAuth } from '../../context/AuthContext';
import './admin.css';

export default function ServicesManagementPage() {
  const { token } = useAuth();
  const [availability, setAvailability] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [confirmation, setConfirmation] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState('');
  const pending = useRef(false);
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
        setService(previous => previous || result.services[0] || '');
      })
      .catch(failure => {
        if (controller.signal.aborted) return;
        if (failure.status !== 401) setLoadError(failure.message);
      });
    return () => controller.abort();
  }, [token, revision]);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    listServiceAvailability(token, signal).then(services => {
      if (!controller.signal.aborted) setAvailability({ services });
    }).catch(error => {
      if (!controller.signal.aborted) setAvailability({ error: error.status === 404
        ? 'Global availability is unavailable on this server.' : error.message });
    });
    return () => controller.abort();
  }, [token, refresh]);

  function refreshAvailability() {
    setAvailability(null);
    setRefresh(value => value + 1);
  }

  async function confirmAvailability() {
    if (pending.current || !confirmation) return;
    pending.current = true;
    setUpdating(true);
    setUpdateError('');
    const { name, isEnabled } = confirmation;
    try {
      await updateServiceAvailability(token, name, !isEnabled);
      setConfirmation(null);
      setSuccess(name + (isEnabled ? ' was restricted.' : ' was enabled.'));
      refreshAvailability();
    } catch (failure) {
      if (failure.status === 404) {
        setConfirmation(null);
        setSaveError('The service or availability endpoint was not found. Check the current service list.');
        refreshAvailability();
      } else if (failure.status !== 401) setUpdateError(failure.message);
    } finally {
      pending.current = false;
      setUpdating(false);
    }
  }

  const names = [...new Set([...(data?.services ?? []), ...(availability?.services?.map(item => item.name) ?? [])])];
  const selected = service || names[0] || '';
  const current = availability?.services?.find(item => item.name === selected);
  const busy = updating || creating || saving;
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
    if (pending.current || creating || !data?.catalogReady) return;
    const name = newName.trim();
    if (!name) {
      setCreateError('Enter a service name.');
      return;
    }
    pending.current = true;
    setCreating(true);
    setCreateError('');
    try {
      const created = await createService(token, name);
      setData(previous => ({
        ...previous,
        services: [...previous.services, created.name],
        configuredServices: [...previous.configuredServices, created.name],
      }));
      refreshAvailability();
      setService(created.name);
      setSearch('');
      setAccessFilter('all');
      setAdding(false);
      setSuccess(`${created.name} was added to the service catalog.`);
    } catch (failure) {
      if (failure.status !== 401) setCreateError(failure.message);
    } finally {
      pending.current = false;
      setCreating(false);
    }
  }

  async function saveAccess(event) {
    event.preventDefault();
    if (pending.current || saving || changes.size === 0) return;
    pending.current = true;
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
          if (failure.status === 401) return;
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
      pending.current = false;
      setSaving(false);
    }
  }

  return <div className="service-page">
    <div className="log-heading">
      <div><p>ADMINISTRATION</p><h1>Admin Services</h1><span>Manage services, control their availability for all employees, and assign individual access.</span></div>
    </div>
    {loadError && <div className="admin-error" role="alert">
      {loadError} <button className="btn btn-secondary" onClick={() => {
        setLoadError('');
        setRevision(value => value + 1);
      }}>Try again</button>
    </div>}
    {success && <p className="admin-success" role="status">{success}</p>}
    {saveError && <p className="admin-error" role="alert">{saveError}</p>}
    <section className="service-card" aria-labelledby="service-heading" aria-busy={!availability || updating}>
      <header>
        <Icon name="layers" size={31} />
        <div><h2 id="service-heading">Service Management</h2><p>Select a service and manage its global availability.</p></div>
        <button className="btn" disabled={!data || busy || changes.size > 0} onClick={() => {
          setNewName('');
          setCreateError('');
          setSuccess('');
          setAdding(true);
        }}><span aria-hidden="true">＋</span> Add Service</button>
      </header>
      <div className="service-controls">
        <div className="field">
          <label htmlFor="admin-service">Service</label>
          <select id="admin-service" className="input" value={selected} disabled={!names.length || changes.size > 0 || busy}
            onChange={event => selectService(event.target.value)}>
            {!names.length && <option value="">{!availability || (!data && !loadError) ? 'Loading services…' : 'No services available'}</option>}
            {names.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
        <div className="service-global">
          <div className="field"><strong>Global Status</strong>
            {current ? <span className={current.isEnabled ? 'svc-pill dot yes' : 'svc-pill dot no'}>
              {current.isEnabled ? 'Enabled' : 'Restricted'}
            </span> : <span role="status">{availability ? 'Unknown' : 'Loading…'}</span>}
          </div>
          {current && <button className={current.isEnabled ? 'btn svc-restrict' : 'btn'} disabled={busy || changes.size > 0}
            onClick={() => { setUpdateError(''); setSuccess(''); setSaveError(''); setConfirmation(current); }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <rect x="4" y="10" width="16" height="12" rx="2" /><path d={current.isEnabled ? 'M7 10V7a5 5 0 0 1 10 0v3M12 15v3' : 'M7 10V7a5 5 0 0 1 10 0M12 15v3'} />
            </svg>{current.isEnabled ? 'Restrict Service' : 'Enable Service'}
          </button>}
        </div>
        <div className="service-info"><Icon name="info" size={22} />
          <span>{current?.isEnabled === false
            ? 'This service is unavailable to everyone. The table shows saved individual permissions, which take effect when enabled.'
            : 'Restricting a service makes it unavailable to all employees. Individual permissions are preserved.'}</span>
        </div>
      </div>
      {availability && (availability.error || (selected && !current)) && <div className="admin-error" role="alert">
        {availability.error || 'Global status was not returned for this service.'} <button className="btn btn-secondary" onClick={refreshAvailability}>Try again</button>
      </div>}
    </section>
    <section className="service-card admin-panel" aria-labelledby="access-heading" aria-busy={saving || (!data && !loadError)}>
      <header><Icon name="users" size={30} /><div><h2 id="access-heading">Employee Access</h2>
        <p>Manage which employees can access the selected service.</p></div>
      </header>
      {!data && !loadError && <p role="status">Loading service access…</p>}
      {data && !data.services.includes(service) && <p>Employee permissions are unavailable for this service.</p>}
      {data?.services.includes(service) && <form onSubmit={saveAccess}>
        {isConfigured && <p className="muted-text">Configured only. Permissions can be assigned before this service has a module.</p>}
        <div className="admin-panel-heading">
          <div className="field">
            <label htmlFor="employee-access">Current access</label>
            <select id="employee-access" className="input" value={accessFilter} onChange={event => setAccessFilter(event.target.value)}>
              <option value="all">All employees</option>
              <option value="allowed">Has access</option>
              <option value="denied">No access</option>
            </select>
          </div>
          <label className="admin-search"><Icon name="search" size={21} />
            <span className="admin-sr">Search by name or employee code</span>
            <input className="input" type="search" placeholder="Search by name or employee code..." value={search}
              onChange={event => setSearch(event.target.value)} />
          </label>
        </div>
        {employees.length ? <div className="admin-table-wrap" role="region" aria-label="Employee permissions" tabIndex={0}><table>
          <thead><tr>{['Employee Code', 'Full Name', 'Position', 'Account Status', 'Current Access', 'Allow Access'].map(label =>
            <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{employees.map(employee => <tr key={employee.employeeCode}>
            <td>{employee.employeeCode}</td><td><strong>{employee.fullName}</strong></td><td>{employee.position}</td>
            <td><span className={employee.isActive ? 'svc-pill dot yes' : 'svc-pill dot no'}>{employee.isActive ? 'Active' : 'Inactive'}</span></td>
            <td><span className={hasAccess(employee) ? 'svc-pill yes' : 'svc-pill no'}>{hasAccess(employee) ? 'Allowed' : 'Not allowed'}</span></td>
            <td><input type="checkbox" aria-label={`Allow ${service} access for ${employee.fullName}`}
              checked={changes.get(employee.employeeCode) ?? hasAccess(employee)} disabled={saving}
              onChange={event => changeAccess(employee, event.target.checked)} /></td>
          </tr>)}</tbody>
        </table></div> : <p role="status">{data.employees.length ? 'No matching employees.' : 'No employees yet.'}</p>}
        {changes.size > 0 && <div className="admin-form-actions">
          <button type="button" className="btn btn-secondary" disabled={saving || !changes.size} onClick={() => {
            setChanges(new Map());
            setSaveError('');
          }}>Discard Changes</button>
          <button className="btn" disabled={saving || !changes.size}>
            {saving ? 'Saving…' : changes.size ? `Save Changes (${changes.size})` : 'Save Changes'}
          </button>
        </div>}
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
    {confirmation && <Modal busy={updating} onClose={() => setConfirmation(null)}
      title={ (confirmation.isEnabled ? 'Restrict ' : 'Enable ') + confirmation.name + '?' }>
      <p>{confirmation.isEnabled
        ? 'This action will make ' + confirmation.name + ' unavailable to all employees, regardless of their individual permissions.'
        : 'Employees will regain access to ' + confirmation.name + ' according to their existing individual permissions.'}</p>
      <p>Existing employee permissions will be preserved.</p>
      {updateError && <p role="alert" className="admin-error">{updateError}</p>}
      <div className="admin-form-actions">
        <button className="btn btn-secondary" disabled={updating} onClick={() => setConfirmation(null)}>Cancel</button>
        <button className={confirmation.isEnabled ? 'btn btn-danger' : 'btn'} disabled={updating} onClick={confirmAvailability}>
          {updating ? 'Saving…' : confirmation.isEnabled ? 'Confirm Restriction' : 'Confirm Enable'}
        </button>
      </div>
    </Modal>}
  </div>;
}

