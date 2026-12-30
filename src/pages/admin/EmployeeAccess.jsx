import { useMemo } from 'react';
import Icon from '../../components/Icon';
import { accessFor, serviceIdOf } from './serviceHelpers';

export default function EmployeeAccess({
  data, selectedServiceId, currentDisplayName, busy, changeSelection,
  search, setSearch, accessFilter, setAccessFilter,
}) {
  const isConfigured = data?.configuredServices?.some(item =>
    (typeof item === 'string' ? item : serviceIdOf(item)) === selectedServiceId);
  const query = search.trim().toLowerCase();
  const employees = useMemo(() => (data?.employees ?? []).filter(employee => {
    const state = accessFor(employee, selectedServiceId);
    const matches = employee.fullName.toLowerCase().includes(query) || employee.employeeCode.toLowerCase().includes(query);
    const allowed = state?.hasAccess === true;
    return matches && (accessFilter === 'all' || allowed === (accessFilter === 'allowed'));
  }), [data, selectedServiceId, query, accessFilter]);

  return <section className="service-card admin-panel employee-access" aria-labelledby="access-heading" aria-busy={busy}>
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
            return <tr key={employee.employeeCode}>
              <td>{employee.employeeCode}</td><td><strong>{employee.fullName}</strong></td><td>{employee.position || '–'}</td>
              <td><span className={`svc-pill dot ${employee.isActive ? 'yes' : 'no'}`}>{employee.isActive ? 'Active' : 'Inactive'}</span></td>
              <td><span className={`svc-pill ${state?.hasAccess ? 'yes' : 'no'}`}>{state?.hasAccess ? 'Allowed' : 'Not allowed'}</span></td>
              <td><input type="checkbox" aria-label={`Select ${employee.fullName} for ${currentDisplayName}`} checked={state?.isSelected === true}
                disabled={busy || !state} onChange={event => changeSelection(employee, event.target.checked)} /></td>
            </tr>;
          })}</tbody>
        </table></div> : <p role="status">{data.employees.length ? 'No matching employees.' : 'No employees yet.'}</p>}
      </>}
    </section>;
}
