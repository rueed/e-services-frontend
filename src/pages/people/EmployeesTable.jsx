import HistoryButton from '../evaluations/HistoryDrawer';
import { useState,useEffect } from 'react';
import EmployeeDetails from './EmployeeDetails';
import { PERSON_STATUSES, personStatus, personStatusName } from '../dashboard/dashboardData';
import './people.css';
import '../evaluations/evaluations.css';
import PeopleCharts from './PeopleCharts';
import { Avatar } from '../dashboard/DashParts';
import { ChevronRight, Download } from 'lucide-react';
import { downloadCsv } from '../../utils/exportCsv';

// the tabs above the table: All + one tab per status
const TABS = [{ key: 'All', name: 'All' }, ...PERSON_STATUSES];

const MIN_OBJECTIVES = 3;

// downloads the rows that are shown in the table as a .csv file (opens in Excel)
// HR gets the department and manager columns too
function exportCsv(rows, showOrg) {
  const header = showOrg
    ? ['Employee', 'Email', 'Department', 'Manager', 'Objectives', 'Status', 'Pending', 'Evaluation']
    : ['Employee', 'Email', 'Objectives', 'Status', 'Pending'];
  const lines = rows.map((r) => (showOrg
    ? [r.employee.fullName, r.employee.email, r.employee.department, r.employee.managerName,
      r.list.length, personStatusName(r.status), r.pending, r.evalStatus?.text || '']
    : [r.employee.fullName, r.employee.email, r.list.length, personStatusName(r.status), r.pending]));
  downloadCsv(showOrg ? 'all-employees' : 'my-team', header, lines);
}

const SORTS = {
  name: (a, b) => a.employee.fullName.localeCompare(b.employee.fullName),
  department: (a, b) => (a.employee.department || '').localeCompare(b.employee.department || ''),
  pending: (a, b) => b.pending - a.pending,
  objectives: (a, b) => b.list.length - a.list.length,
};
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
  tab: tabProp,
  onTabChange,
}) {
  const [search, setSearch] = useState('');
  const [tabState, setTabState] = useState('All');
  // the tab can be controlled by the page (My team's banner) or kept here
  const tab = tabProp ?? tabState;
  const setTab = onTabChange ?? setTabState;
  const [department, setDepartment] = useState('All'); // HR only
  const [sortBy, setSortBy] = useState('name'); // HR only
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
  const departments = [...new Set(employees.map((e) => e.department || 'No department'))].sort();
  const inDepartment = (r) => department === 'All' || (r.employee.department || 'No department') === department;
  const countOf = (key) => rows.filter(inDepartment).filter((r) => key === 'All' || r.status === key).length;

  const text = search.trim().toLowerCase();
  const visible = rows.filter((r) => {
    const matchesTab = tab === 'All' || r.status === tab;
    const matchesSearch = `${r.employee.fullName} ${r.employee.email || ''}`
      .toLowerCase()
      .includes(text);
    return matchesTab && matchesSearch && inDepartment(r);
  });
  if (showOrg) visible.sort(SORTS[sortBy]);
  // a manager sees the people waiting for a decision first
  if (canReview) visible.sort((a, b) => (b.pending > 0) - (a.pending > 0));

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
        <div className="people-tools">
          {showOrg && (
            <>
              <select className="people-select" value={department} onChange={(e) => setDepartment(e.target.value)} aria-label="Department">
                <option value="All">All departments</option>
                {departments.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <select className="people-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sort by">
                <option value="name">Sort: Name</option>
                <option value="department">Sort: Department</option>
                <option value="pending">Sort: Most pending</option>
                <option value="objectives">Sort: Most objectives</option>
              </select>
            </>
          )}
          <input
            className="people-search"
            placeholder="Search by name or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="people-export" onClick={() => exportCsv(visible, showOrg)} disabled={visible.length === 0}>
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>
      {showOrg && (
        <p className="people-count muted">
          Showing {visible.length} of {rows.length} employees
          {department !== 'All' && <> in <strong>{department}</strong></>}
        </p>
      )}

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
              <th>History</th>
              {canReview && <th aria-label="Open" />}
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={showOrg ? 8 : canReview ? 6 : 5} className="muted">
                  No employees match.
                </td>
              </tr>
            )}

            {visible.map((r) => (
              <tr
                key={r.employee.id}
                className={canReview && r.pending > 0 ? 'row-waiting' : ''}
                onClick={() => setOpenId(r.employee.id)}
              >
                <td>
                  <div className="people-person">
                    <Avatar name={r.employee.fullName} />
                    <div>
                      <strong>{r.employee.fullName}</strong>
                      {r.employee.email && <div className="muted people-email">{r.employee.email}</div>}
                    </div>
                  </div>
                </td>
                {showOrg && <td>{r.employee.department ? <span className="dept-chip">{r.employee.department}</span> : '-'}</td>}
                {showOrg && <td>{r.employee.managerName || '-'}</td>}
                <td>{r.list.length}</td>
                <td>
                  <span className={`status-chip status-${r.status}`}>
                    {personStatusName(r.status)}
                  </span>
                </td>
                <td>
                  {r.pending > 0
                    ? <span className="pending-chip">{r.pending} to review</span>
                    : <span className="muted">0</span>}
                </td>
                {showOrg && (
                  <td>
                    {r.evalStatus
                      ? <span className={`badge ${r.evalStatus.cls}`}>{r.evalStatus.text}</span>
                      : <span className="muted">-</span>}
                  </td>
                )}
                <td onClick={(e) => e.stopPropagation()}>
                  <HistoryButton userId={r.employee.id} employeeName={r.employee.fullName} iconOnly />
                </td>
                {canReview && (
                  <td className="row-open-cell">
                    {r.pending > 0 ? <span className="row-review">Review</span> : null}
                    <ChevronRight size={18} />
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