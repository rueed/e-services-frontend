import { useState,useEffect } from 'react';
import { Link } from 'react-router-dom';
import { History } from 'lucide-react';import EmployeeDetails from './EmployeeDetails';
import { PERSON_STATUSES, personStatus, personStatusName } from '../dashboard/dashboardData';
import './people.css';
import '../evaluations/evaluations.css';
import PeopleCharts from './PeopleCharts';

// the tabs above the table: All + one tab per status
const TABS = [{ key: 'All', name: 'All' }, ...PERSON_STATUSES];

const MIN_OBJECTIVES = 3;
// Combined evaluation status for one employee's objectives, same logic as
// the Team Evaluations page: only meaningful once they have 3+ approved objectives.
function evaluationStatus(objectives) {
  const approved = objectives.filter((o) => o.status === 'Approved');
  if (approved.length < MIN_OBJECTIVES) return null;

  const pending = approved.filter((o) => o.evaluationStatus === 'PendingManagerReview');
  const awaitingEmployee = approved.filter((o) => o.evaluationStatus === 'AwaitingEmployeeResponse');
  const resolved = approved.filter((o) => o.evaluationStatus === 'Resolved');
  const allNotRated = approved.every((o) => o.evaluationStatus === 'NotRated');

  if (pending.length > 0) return { text: 'Pending review', cls: 'badge-info' };
  if (allNotRated) return { text: 'Waiting for employee', cls: 'badge-info' };
  if (awaitingEmployee.length > 0) return { text: 'Awaiting sign-off', cls: 'badge-info' };
  if (resolved.some((o) => o.managerAccepted === false)) return { text: 'Re-evaluated', cls: 'badge-warning' };
  return { text: 'Approved', cls: 'badge-success' };
}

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

    // freeze the page behind the popup so it can't be scrolled while it's open
  useEffect(() => {
    document.body.style.overflow = openId != null ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [openId]);

  // one row per employee, with their objectives and their single status
  const rows = employees.map((employee) => {
    const list = objectives.filter((o) => o.userId === employee.id);
    return {
      employee,
      list,
      status: personStatus(list),
      pending: list.filter((o) => o.status === 'PendingApproval').length,
      evalStatus: evaluationStatus(list),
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
        <input
          className="people-search"
          placeholder="Search by name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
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
              {showOrg && <th>Evaluation</th>}
              {showOrg && <th>History</th>}
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={showOrg ? 8 : 4} className="muted">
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
                {showOrg && (
                  <td>
                    {r.evalStatus
                      ? <span className={`badge ${r.evalStatus.cls}`}>{r.evalStatus.text}</span>
                      : <span className="muted">-</span>}
                  </td>
                )}
                {showOrg && (
                  <td onClick={(e) => e.stopPropagation()}>
                    <Link to={`/performance/history/${r.employee.id}`} state={{ employeeName: r.employee.fullName }} className="btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <History size={16} /> View history
                    </Link>
                  </td>
                )}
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
              showEvaluation={showOrg}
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