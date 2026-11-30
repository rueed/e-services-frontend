import { useState } from 'react';
import EmployeeDetails from './EmployeeDetails';
import { PERSON_STATUSES, personStatus, personStatusName } from '../dashboard/dashboardData';
import './people.css';
import PeopleCharts from './PeopleCharts';

// the tabs above the table: All + one tab per status
const TABS = [{ key: 'All', name: 'All' }, ...PERSON_STATUSES];

// Table of employees with a search box and status tabs.
// Clicking a row opens their objectives in a popup.
function EmployeesTable({
  employees,
  objectives,
  showOrg,
  canReview,
  onApprove,
  onReject,
}) {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('All');
  const [openId, setOpenId] = useState(null); // the employee whose popup is open

  // one row per employee, with their objectives and their single status
  const rows = employees.map((employee) => {
    const list = objectives.filter((o) => o.userId === employee.id);
    return {
      employee,
      list,
      status: personStatus(list),
      pending: list.filter((o) => o.status === 'PendingApproval').length,
    };
  });

  // the numbers on the tabs (they ignore the search box)
  const countOf = (key) => (key === 'All' ? rows.length : rows.filter((r) => r.status === key).length);

  const text = search.trim().toLowerCase();
  const visible = rows.filter((r) => {
    const matchesTab = tab === 'All' || r.status === tab;
    const matchesSearch = `${r.employee.fullName} ${r.employee.email || ''}`
      .toLowerCase()
      .includes(text);
    return matchesTab && matchesSearch;
  });

  const opened = rows.find((r) => r.employee.id === openId);

  if (employees.length === 0) {
    return <div className="card"><p className="muted">No employees to show.</p></div>;
  }

  return (
    <div>
      <PeopleCharts rows={rows} showOrg={showOrg} />
      <div className="people-toolbar">
        <input
          className="people-search"
          placeholder="Search by name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="people-tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`people-tab ${tab === t.key ? 'active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.name} <span>{countOf(t.key)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="card people-card">
        <table className="people-table">
          <thead>
            <tr>
              <th>Employee</th>
              {showOrg && <th>Department</th>}
              {showOrg && <th>Manager</th>}
              <th>Objectives</th>
              <th>Status</th>
              <th>Pending</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={showOrg ? 6 : 4} className="muted">
                  No employees match.
                </td>
              </tr>
            )}

            {visible.map((r) => (
              <tr key={r.employee.id} onClick={() => setOpenId(r.employee.id)}>
                <td>
                  <strong>{r.employee.fullName}</strong>
                  {r.employee.email && <div className="muted people-email">{r.employee.email}</div>}
                </td>
                {showOrg && <td>{r.employee.department || '-'}</td>}
                {showOrg && <td>{r.employee.managerName || '-'}</td>}
                <td>{r.list.length}</td>
                <td>
                  <span className={`status-chip status-${r.status}`}>
                    {personStatusName(r.status)}
                  </span>
                </td>
                <td>{r.pending}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {opened && (
        <div className="people-popup-overlay" onClick={() => setOpenId(null)}>
          <div className="people-popup" onClick={(e) => e.stopPropagation()}>
            <button className="people-popup-close" type="button" onClick={() => setOpenId(null)}>
              ✕
            </button>
            <EmployeeDetails
              employee={opened.employee}
              objectives={opened.list}
              canReview={canReview}
              onApprove={onApprove}
              onReject={onReject}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default EmployeesTable;