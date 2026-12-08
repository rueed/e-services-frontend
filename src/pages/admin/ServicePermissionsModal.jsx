import { useEffect, useState } from 'react';
import { getServicePermissions, updateServicePermission } from '../../api/servicePermissionsApi';
import Modal from '../../components/Modal';

const defaultServices = ['Performance', 'Timesheet'];

export default function ServicePermissionsModal({ employee, token, handleError, onClose, services = defaultServices }) {
  const [permissions, setPermissions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const data = await getServicePermissions(token, employee.employeeCode, controller.signal);
        if (typeof data?.performance !== 'boolean' || typeof data?.timesheet !== 'boolean') throw new Error('The server returned unexpected permission values.');
        if (!controller.signal.aborted) setPermissions(data);
      } catch (failure) {
        if (!controller.signal.aborted) {
          setError(failure.message);
          if (failure.status === 401) handleError(failure);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [employee.employeeCode, token, handleError, revision]);

  async function change(service, isAllowed) {
    if (saving) return;
    setSaving(true); setError(''); setSuccess('');
    try {
      await updateServicePermission(token, employee.employeeCode, service, isAllowed);
      const data = await getServicePermissions(token, employee.employeeCode);
      if (typeof data?.performance !== 'boolean' || typeof data?.timesheet !== 'boolean') throw new Error('The server returned unexpected permission values.');
      setPermissions(data);
      setSuccess(`${service} submission permission saved.`);
    } catch (failure) {
      setPermissions(null);
      setError(`${failure.message} Refresh permissions to see the current values.`);
      if (failure.status === 401) handleError(failure);
    } finally { setSaving(false); }
  }

  return <Modal title="Service Permissions" onClose={onClose} busy={saving}>
    <dl className="hub-account"><dt>Full name</dt><dd>{employee.fullName}</dd><dt>Employee code</dt><dd>{employee.employeeCode}</dd><dt>Position</dt><dd>{employee.position}</dd></dl>
    <p className="muted-text">These settings control submissions. Approval access is managed separately.</p>
    {loading ? <p role="status">Loading permissions...</p> : permissions && <div className="admin-form" aria-busy={saving}>
      {services.map(service => <label className="admin-checkbox" key={service}>
        <input type="checkbox" checked={permissions[service.toLowerCase()]} disabled={saving} onChange={event => change(service, event.target.checked)} />
        <span><strong>{service}:</strong> {permissions[service.toLowerCase()] ? 'Allowed' : 'Not Allowed'}</span>
      </label>)}
    </div>}
    {saving && <p role="status">Saving and refreshing permissions...</p>}
    {success && <p className="admin-success" role="status">{success}</p>}
    {error && <div className="admin-error" role="alert">{error} <button type="button" className="btn btn-secondary" onClick={() => { setError(''); setLoading(true); setRevision(value => value + 1); }}>Refresh permissions</button></div>}
  </Modal>;
}
