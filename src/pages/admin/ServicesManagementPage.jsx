import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../components/Icon';
import Modal from '../../components/Modal';
import {
  createService, deleteService, listServiceManagement, renameService,
  updateServiceAvailability, updateServicePermission, updateServiceRestriction,
} from '../../api/servicePermissionsApi';
import './services-management.css';
import './admin.css';

const serviceIdOf = service => service?.serviceId ?? service?.name;
const accessFor = (employee, serviceId) => employee.services?.find(item => serviceIdOf(item) === serviceId);
const protectedService = serviceId => ['performance', 'timesheet'].includes(serviceId?.toLowerCase());
const validDisplayName = displayName => displayName.length > 0 && displayName.length <= 100 &&
  displayName === displayName.trim() && /^[\p{L}\p{N} .&()_-]+$/u.test(displayName);

export default function ServicesManagementPage() {
  const [data, setData] = useState(null);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [accessFilter, setAccessFilter] = useState('all');
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingEmployeeKeys, setPendingEmployeeKeys] = useState([]);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [draftDisplayName, setDraftDisplayName] = useState('');
  const [renameError, setRenameError] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [updatingAvailability, setUpdatingAvailability] = useState(false);
  const pendingEmployees = useRef(new Set());
  const pendingRestriction = useRef(false);
  const pendingAvailability = useRef(false);
  const pendingRename = useRef(false);
  const requestSequence = useRef(new Map());
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    listServiceManagement(signal).then(result => {
      if (controller.signal.aborted) return;
      setData(result);
      setSelectedServiceId(previous => result.services.some(item => serviceIdOf(item) === previous)
        ? previous : serviceIdOf(result.services[0]) ?? '');
    }).catch(error => {
      if (!controller.signal.aborted && error.status !== 401) setLoadError(error.message);
    });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const closeOnEscape = event => { if (event.key === 'Escape') setDrawerOpen(false); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [drawerOpen]);

  const services = data?.services ?? [];
  const currentService = services.find(item => serviceIdOf(item) === selectedServiceId);
  const currentDisplayName = currentService?.displayName || currentService?.name || selectedServiceId;
  const isConfigured = data?.configuredServices?.some(item =>
    (typeof item === 'string' ? item : serviceIdOf(item)) === selectedServiceId);
  const query = search.trim().toLowerCase();
  const employees = useMemo(() => (data?.employees ?? []).filter(employee => {
    const state = accessFor(employee, selectedServiceId);
    const matches = employee.fullName.toLowerCase().includes(query) || employee.employeeCode.toLowerCase().includes(query);
    const allowed = state?.hasAccess === true;
    return matches && (accessFilter === 'all' || allowed === (accessFilter === 'allowed'));
  }), [data, selectedServiceId, query, accessFilter]);

  function selectService(serviceId) {
    setSelectedServiceId(serviceId);
    setDrawerOpen(true);
    setSaveError('');
  }

  function updateEmployeeState(employeeCode, serviceId, update) {
    setData(previous => ({ ...previous,
      employees: previous.employees.map(employee => employee.employeeCode !== employeeCode ? employee : {
        ...employee, services: employee.services.map(item => serviceIdOf(item) === serviceId ? update(item, employee) : item),
      }),
    }));
  }

  function updateService(serviceId, update) {
    setData(previous => ({ ...previous, services: previous.services.map(item =>
      serviceIdOf(item) === serviceId ? update(item) : item) }));
  }

  async function changeSelection(employee, isSelected) {
    const serviceId = selectedServiceId;
    const key = `${serviceId}\u0000${employee.employeeCode}`;
    if (pendingEmployees.current.has(key) || pendingRestriction.current || pendingAvailability.current || pendingRename.current) return;
    const before = accessFor(employee, serviceId);
    if (!before || before.isSelected === isSelected) return;
    const beforeCount = currentService.selectedEmployeeCount ?? 0;
    pendingEmployees.current.add(key);
    setPendingEmployeeKeys(previous => [...previous, key]);
    const sequence = (requestSequence.current.get(key) ?? 0) + 1;
    requestSequence.current.set(key, sequence);
    setSaving(true); setSaveError('');
    updateEmployeeState(employee.employeeCode, serviceId, item => ({ ...item, isSelected,
      hasAccess: employee.isActive && currentService.isEnabled && (!item.restricted || isSelected) }));
    updateService(serviceId, item => ({ ...item,
      selectedEmployeeCount: Math.max(0, (item.selectedEmployeeCount ?? 0) + (isSelected ? 1 : -1)) }));
    try {
      const response = await updateServicePermission(employee.employeeCode, serviceId, isSelected);
      if (requestSequence.current.get(key) !== sequence) return;
      updateEmployeeState(employee.employeeCode, serviceId, item => ({ ...item,
        isSelected: response?.isSelected ?? isSelected,
        hasAccess: response?.hasAccess ?? (employee.isActive && currentService.isEnabled && (!item.restricted || isSelected)),
      }));
      if (typeof response?.selectedEmployeeCount === 'number') updateService(serviceId, item => ({
        ...item, selectedEmployeeCount: response.selectedEmployeeCount,
      }));
    } catch (error) {
      if (requestSequence.current.get(key) === sequence) {
        updateEmployeeState(employee.employeeCode, serviceId, item => ({ ...item,
          isSelected: before.isSelected, hasAccess: before.hasAccess }));
        updateService(serviceId, item => ({ ...item, selectedEmployeeCount: beforeCount }));
        if (error.status !== 401) setSaveError(error.message);
      }
    } finally {
      pendingEmployees.current.delete(key);
      setPendingEmployeeKeys(previous => previous.filter(item => item !== key));
      setSaving(pendingEmployees.current.size > 0 || pendingRestriction.current);
    }
  }

  async function changeRestriction(restricted) {
    const service = currentService;
    const serviceId = serviceIdOf(service);
    if (!service || pendingRestriction.current || pendingAvailability.current || pendingRename.current || pendingEmployees.current.size || service.restricted === restricted) return;
    pendingRestriction.current = true;
    setSaving(true); setSaveError('');
    updateService(serviceId, item => ({ ...item, restricted }));
    setData(previous => ({ ...previous, employees: previous.employees.map(employee => ({ ...employee,
      services: employee.services.map(item => serviceIdOf(item) === serviceId ? { ...item, restricted,
        hasAccess: employee.isActive && service.isEnabled && (!restricted || item.isSelected) } : item),
    })) }));
    try {
      const response = await updateServiceRestriction(serviceId, restricted);
      if (typeof response?.selectedEmployeeCount === 'number') updateService(serviceId, item => ({ ...item,
        selectedEmployeeCount: response.selectedEmployeeCount }));
    } catch (error) {
      updateService(serviceId, item => ({ ...item, restricted: service.restricted }));
      setData(previous => ({ ...previous, employees: previous.employees.map(employee => ({ ...employee,
        services: employee.services.map(item => serviceIdOf(item) === serviceId ? { ...item, restricted: service.restricted,
          hasAccess: employee.isActive && service.isEnabled && (!service.restricted || item.isSelected) } : item),
      })) }));
      if (error.status !== 401) setSaveError(error.message);
    } finally { pendingRestriction.current = false; setSaving(pendingEmployees.current.size > 0); }
  }

  async function changeAvailability(isEnabled) {
    const service = currentService;
    const serviceId = serviceIdOf(service);
    if (!service || pendingAvailability.current || pendingRestriction.current || pendingRename.current || pendingEmployees.current.size || service.isEnabled === isEnabled) return;
    pendingAvailability.current = true; setUpdatingAvailability(true); setSaveError('');
    updateService(serviceId, item => ({ ...item, isEnabled }));
    setData(previous => ({ ...previous, employees: previous.employees.map(employee => ({ ...employee,
      services: employee.services.map(item => serviceIdOf(item) === serviceId ? { ...item,
        hasAccess: employee.isActive && isEnabled && (!item.restricted || item.isSelected) } : item),
    })) }));
    try {
      const response = await updateServiceAvailability(serviceId, isEnabled);
      if (typeof response?.isEnabled === 'boolean' && response.isEnabled !== isEnabled) {
        updateService(serviceId, item => ({ ...item, isEnabled: response.isEnabled }));
      }
    } catch (error) {
      updateService(serviceId, item => ({ ...item, isEnabled: service.isEnabled }));
      setData(previous => ({ ...previous, employees: previous.employees.map(employee => ({ ...employee,
        services: employee.services.map(item => serviceIdOf(item) === serviceId ? { ...item,
          hasAccess: employee.isActive && service.isEnabled && (!item.restricted || item.isSelected) } : item),
      })) }));
      if (error.status !== 401) setSaveError(error.message);
    } finally { pendingAvailability.current = false; setUpdatingAvailability(false); }
  }

  async function saveDisplayName(event) {
    event.preventDefault();
    const displayName = draftDisplayName.trim();
    if (!validDisplayName(displayName)) {
      setRenameError('Use 1–100 letters, numbers, spaces, periods, ampersands, parentheses, underscores or hyphens.');
      return;
    }
    if (pendingRename.current || pendingEmployees.current.size || pendingAvailability.current || pendingRestriction.current) return;
    const serviceId = selectedServiceId;
    pendingRename.current = true; setRenaming(true); setRenameError('');
    try {
      const renamed = await renameService(serviceId, displayName);
      const name = renamed?.displayName || displayName;
      setData(previous => ({ ...previous,
        services: previous.services.map(item => serviceIdOf(item) === serviceId ? { ...item, displayName: name } : item),
        employees: previous.employees.map(employee => ({ ...employee, services: employee.services.map(item =>
          serviceIdOf(item) === serviceId ? { ...item, displayName: name } : item) })),
      }));
      setDraftDisplayName(name); setEditingName(false);
    } catch (error) { if (error.status !== 401) setRenameError(error.message); }
    finally { pendingRename.current = false; setRenaming(false); }
  }

  async function removeService() {
    if (!deleteConfirmation || protectedService(serviceIdOf(deleteConfirmation))) return;
    const removedId = serviceIdOf(deleteConfirmation);
    setDeleting(true); setDeleteError('');
    try {
      await deleteService(removedId);
      setDeleteConfirmation(null); setDrawerOpen(false); setLoadError('');
      setData(null);
      setSelectedServiceId('');
      setRevision(value => value + 1);
    } catch (error) { if (error.status !== 401) setDeleteError(error.message); }
    finally { setDeleting(false); }
  }

  async function submitService(event) {
    event.preventDefault();
    if (creating || !data?.catalogReady) return;
    const name = newName.trim();
    if (!validDisplayName(name)) { setCreateError('Enter a valid service name (1–100 supported characters).'); return; }
    setCreating(true); setCreateError('');
    try {
      const created = await createService(name);
      const service = { ...created, serviceId: created.serviceId ?? created.name ?? name,
        name: created.name ?? created.serviceId ?? name, displayName: created.displayName ?? name };
      setData(previous => ({ ...previous, services: [...previous.services, service],
        employees: previous.employees.map(employee => ({ ...employee, services: [...(employee.services ?? []), {
          serviceId: service.serviceId, name: service.name, displayName: service.displayName,
          restricted: true, isSelected: false, hasAccess: false,
        }] })) }));
      setSelectedServiceId(service.serviceId); setDrawerOpen(true); setSearch(''); setAccessFilter('all'); setAdding(false);
    } catch (error) { if (error.status !== 401) setCreateError(error.message); }
    finally { setCreating(false); }
  }

  const cardStatus = service => !service.isEnabled ? 'Disabled' : service.restricted ? 'Restricted' : 'Open to everyone';

  return <div className="service-page">
    <div className="log-heading"><div><p>ADMINISTRATION</p><h1>Admin Services</h1><span>Manage services and employee access.</span></div></div>
    {loadError && <div className="admin-error" role="alert">{loadError} <button className="btn btn-secondary" onClick={() => { setLoadError(''); setRevision(value => value + 1); }}>Try again</button></div>}
    {saveError && <p className="admin-error" role="alert">{saveError}</p>}
    <section className="service-card" aria-labelledby="service-heading" aria-busy={!data || creating}>
      <header><Icon name="layers" size={30} /><div><h2 id="service-heading">Service Management</h2><p>Choose a service to manage employee access.</p></div>
        <button className="btn" disabled={!data || creating} onClick={() => { setNewName(''); setCreateError(''); setAdding(true); }}><span aria-hidden="true">＋</span> Add Service</button>
      </header>
      {!data && !loadError && <p role="status">Loading services…</p>}
      {data && !services.length && <p>No services available.</p>}
      <div className="service-list" role="list" aria-label="Services">
        {services.map(service => {
          const serviceId = serviceIdOf(service);
          const displayName = service.displayName || service.name || serviceId;
          return <button type="button" role="listitem" key={serviceId}
            className={`service-tile${serviceId === selectedServiceId ? ' selected' : ''}`} aria-pressed={serviceId === selectedServiceId}
            onClick={() => selectService(serviceId)}>
            <span className="service-tile-icon"><Icon name="layers" size={22} /></span>
            <span className="service-tile-copy"><strong>{displayName}</strong><span className={`service-state ${!service.isEnabled ? 'disabled' : service.restricted ? 'restricted' : 'open'}`}>{cardStatus(service)}</span></span>
          </button>;
        })}
      </div>
    </section>

    <section className="service-card admin-panel employee-access" aria-labelledby="access-heading" aria-busy={saving}>
      <header><Icon name="users" size={28} /><div><h2 id="access-heading">Employee Access{currentDisplayName ? ` · ${currentDisplayName}` : ''}</h2>
        <p>Current access reflects the service restriction and employee eligibility.</p></div></header>
      {data && selectedServiceId && <>
        {isConfigured && <p className="muted-text">Configured service. Access can be managed before its module is available.</p>}
        <div className="admin-panel-heading">
          <div className="field"><label htmlFor="employee-access">Current access</label>
            <select id="employee-access" className="input" value={accessFilter} onChange={event => setAccessFilter(event.target.value)}>
              <option value="all">All employees</option><option value="allowed">Allowed</option><option value="denied">Not allowed</option>
            </select></div>
          <label className="admin-search"><Icon name="search" size={21} /><span className="admin-sr">Search by name or employee code</span>
            <input className="input" type="search" placeholder="Search by name or employee code..." value={search} onChange={event => setSearch(event.target.value)} /></label>
        </div>
        {employees.length ? <div className="admin-table-wrap" role="region" aria-label="Employee permissions" tabIndex={0}><table>
          <thead><tr>{['Employee Code', 'Full Name', 'Position', 'Account Status', 'Current Access', 'Selected Access'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{employees.map(employee => {
            const state = accessFor(employee, selectedServiceId);
            const pending = pendingEmployeeKeys.includes(`${selectedServiceId}\u0000${employee.employeeCode}`);
            return <tr key={employee.employeeCode}>
              <td>{employee.employeeCode}</td><td><strong>{employee.fullName}</strong></td><td>{employee.position || '–'}</td>
              <td><span className={`svc-pill dot ${employee.isActive ? 'yes' : 'no'}`}>{employee.isActive ? 'Active' : 'Inactive'}</span></td>
              <td><span className={`svc-pill ${state?.hasAccess ? 'yes' : 'no'}`}>{state?.hasAccess ? 'Allowed' : 'Not allowed'}</span></td>
              <td><input type="checkbox" aria-label={`Select ${employee.fullName} for ${currentDisplayName}`} checked={state?.isSelected === true}
                disabled={pending || saving || updatingAvailability || renaming || deleting || !state} onChange={event => changeSelection(employee, event.target.checked)} /></td>
            </tr>;
          })}</tbody>
        </table></div> : <p role="status">{data.employees.length ? 'No matching employees.' : 'No employees yet.'}</p>}
      </>}
    </section>

    {currentService && <>
      <button type="button" className={`drawer-scrim${drawerOpen ? ' visible' : ''}`} aria-label="Close service settings"
        aria-hidden={!drawerOpen} tabIndex={drawerOpen ? 0 : -1} onClick={() => setDrawerOpen(false)} />
      <aside className={`service-drawer${drawerOpen ? ' open' : ''}`} aria-labelledby="drawer-title" aria-label={`${currentDisplayName} settings`} aria-hidden={!drawerOpen} inert={!drawerOpen}>
        <header><div><p className="drawer-eyebrow">SERVICE SETTINGS</p><h2 id="drawer-title">{currentDisplayName}</h2></div>
          <button type="button" className="drawer-close" aria-label="Close settings" onClick={() => setDrawerOpen(false)}>×</button></header>
        {editingName ? <form className="rename-form" onSubmit={saveDisplayName}>
          <label htmlFor="service-display-name">Service display name</label>
          <input id="service-display-name" className="input" autoFocus maxLength={100} value={draftDisplayName}
            onChange={event => setDraftDisplayName(event.target.value)} disabled={renaming} />
          {renameError && <p role="alert" className="admin-error">{renameError}</p>}
          <div className="drawer-actions"><button type="button" className="btn btn-secondary" disabled={renaming} onClick={() => { setEditingName(false); setRenameError(''); }}>Cancel</button>
            <button type="submit" className="btn" disabled={renaming}>{renaming ? 'Saving…' : 'Save name'}</button></div>
        </form> : <button type="button" className="edit-name-button" onClick={() => {
          setDraftDisplayName(currentDisplayName); setRenameError(''); setEditingName(true);
        }}>Edit Name</button>}
        {!editingName && <>
          <div className="drawer-mode"><span>Current access mode</span><strong>{!currentService.isEnabled ? 'Disabled' : currentService.restricted ? 'Restricted' : 'Open to everyone'}</strong>
            <small>{!currentService.isEnabled ? 'Nobody can access this service while it is disabled.' : currentService.restricted
              ? 'Only selected eligible employees can access.' : 'All eligible employees can access.'}</small></div>
          <div className="drawer-count"><strong>{currentService.selectedEmployeeCount ?? 0}</strong><span>selected employees</span></div>
          <label className="service-switch-row"><span><strong>Restricted Access</strong><small>Only selected employees can access when enabled.</small></span>
            <input role="switch" type="checkbox" checked={currentService.restricted === true} disabled={saving || updatingAvailability || renaming || deleting}
              onChange={event => changeRestriction(event.target.checked)} /></label>
          <label className="service-switch-row"><span><strong>Service Availability</strong><small>{currentService.isEnabled ? 'Service is enabled.' : 'Disabled: nobody can access.'}</small></span>
            <input role="switch" type="checkbox" checked={currentService.isEnabled === true} disabled={saving || updatingAvailability || renaming || deleting}
              onChange={event => changeAvailability(event.target.checked)} /></label>
          <p className="save-feedback" role="status" aria-live="polite">{saving || updatingAvailability ? 'Saving…' : saveError ? 'Not saved' : 'Saved'}</p>
          {deleteError && <p className="admin-error" role="alert">{deleteError}</p>}
          {protectedService(selectedServiceId) ? <p className="protected-service-note">Built-in services cannot be deleted.</p>
            : <button type="button" className="delete-service-button" disabled={saving || updatingAvailability || renaming || deleting} onClick={() => {
              setDeleteError(''); setDeleteConfirmation(currentService);
            }}>Delete Service</button>}
        </>}
      </aside>
    </>}

    {adding && <Modal title="Add Service" busy={creating} onClose={() => setAdding(false)}><form className="admin-form" onSubmit={submitService} aria-busy={creating}>
      <div className="field"><label htmlFor="new-service-name">Service name</label><input id="new-service-name" className="input" required maxLength={100} value={newName} onChange={event => setNewName(event.target.value)} /></div>
      {!data?.catalogReady && <p className="admin-error" role="alert">The SQL service catalog must be provisioned before services can be added.</p>}
      {createError && <p className="admin-error" role="alert">{createError}</p>}
      <div className="admin-form-actions"><button type="button" className="btn btn-secondary" disabled={creating} onClick={() => setAdding(false)}>Cancel</button>
        <button className="btn" disabled={creating || !data?.catalogReady}>{creating ? 'Saving…' : 'Add Service'}</button></div>
    </form></Modal>}
    {deleteConfirmation && <Modal title={`Delete ${deleteConfirmation.displayName || deleteConfirmation.name}?`} busy={deleting} onClose={() => setDeleteConfirmation(null)}>
      <p>This service will be removed from the active service list. Existing employee permissions and historical activity data will be preserved.</p>
      {deleteError && <p role="alert" className="admin-error">{deleteError}</p>}
      <div className="admin-form-actions"><button type="button" className="btn btn-secondary" disabled={deleting} onClick={() => setDeleteConfirmation(null)}>Cancel</button>
        <button type="button" className="btn btn-danger" disabled={deleting || protectedService(serviceIdOf(deleteConfirmation))} onClick={removeService}>{deleting ? 'Deleting…' : 'Delete Service'}</button></div>
    </Modal>}
  </div>;
}
