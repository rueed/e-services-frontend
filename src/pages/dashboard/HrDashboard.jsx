import { evalStatusColor } from './chartTheme';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { getHrEmployees, getHrObjectives } from '../../api/hrApi';
import KpiCard from '../performance/KpiCard';
import StatusDonut from './StatusDonut';
import { Avatar, PanelHead, ProgressRow } from './DashParts';
import { countPeople, personStatus } from './dashboardData';

const MIN_OBJECTIVES = 3;

// The department can come as text or as an object, so we read it in one place.
function departmentOf(employee) {
  const d = employee.department ?? employee.departmentName;
  return (typeof d === 'object' ? d?.name : d) || 'No department';
}

// Combined evaluation status for one employee's approved objectives.
// Only meaningful once they have 3+ of them (same rule used everywhere else).
function evaluationStatus(objectives) {
  const approved = objectives.filter((o) => o.status === 'Approved');
  if (approved.length < MIN_OBJECTIVES) return null;

  const pending = approved.filter((o) => o.evaluationStatus === 'PendingManagerReview');
  const awaitingEmployee = approved.filter((o) => o.evaluationStatus === 'AwaitingEmployeeResponse');
  const resolved = approved.filter((o) => o.evaluationStatus === 'Resolved');
  const allNotRated = approved.every((o) => o.evaluationStatus === 'NotRated');

  if (pending.length > 0) return 'Pending review';
  if (allNotRated) return 'Waiting for employee';
  if (awaitingEmployee.length > 0) return 'Awaiting sign-off';
  if (resolved.some((o) => o.managerAccepted === false)) return 'Re-evaluated';
  return 'Approved';
}


function countEvalStatus(statuses) {
  const counts = {};
  statuses.forEach((s) => { counts[s] = (counts[s] || 0) + 1; });
  return Object.entries(counts).map(([name, value]) => ({
    key: name, name, value, color: evalStatusColor(name),
  }));
}

// HR dashboard: "who has not set objectives yet?"
// (the table and the department chart are on the "All employees" page)
export default function HrDashboard() {
  const [employees, setEmployees] = useState([]);
  const [objectives, setObjectives] = useState([]); // without drafts
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // runs once, after the first render
  useEffect(() => {
    async function load() {
      try {
        const [employeesData, objectivesData] = await Promise.all([
          getHrEmployees(),
          getHrObjectives(),
        ]);
        setEmployees(employeesData);
        setObjectives(objectivesData.filter((o) => o.status !== 'Draft'));
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <p className="muted-text">Loading...</p>;
  if (error) return <p className="error-text">{error}</p>;

  // one row per employee
  const rows = employees.map((e) => {
    const own = objectives.filter((o) => o.userId === e.id);
    return {
      id: e.id,
      name: e.fullName,
      department: departmentOf(e),
      manager: e.managerName,
      pendingCount: own.filter((o) => o.status === 'PendingApproval').length,
      status: personStatus(own),
      evalStatus: evaluationStatus(own),
    };
  });

  const count = (status) => rows.filter((r) => r.status === status).length;
  const submitted = rows.length - count('NotSubmitted');
  const percent = rows.length === 0 ? 0 : Math.round((submitted / rows.length) * 100);
  const notSubmitted = rows.filter((r) => r.status === 'NotSubmitted');

  // the cards count objectives (not people)
  const pendingObjectives = objectives.filter((o) => o.status === 'PendingApproval').length;
  const rejectedObjectives = objectives.filter((o) => o.status === 'Rejected').length;

  const approvedObjectives = objectives.filter((o) => o.status === 'Approved').length;
  const evaluable = rows.filter((r) => r.evalStatus);
  const evaluationsDone = evaluable.filter((r) => r.evalStatus === 'Approved').length;
  const evalStatusData = countEvalStatus(evaluable.map((r) => r.evalStatus));

  // submission rate per department, lowest first so the ones behind stand out
  const departments = [...new Set(rows.map((r) => r.department))]
    .map((name) => {
      const people = rows.filter((r) => r.department === name);
      return {
        name,
        total: people.length,
        submitted: people.filter((r) => r.status !== 'NotSubmitted').length,
      };
    })
    .sort((a, b) => a.submitted / a.total - b.submitted / b.total);

  // employees whose objectives are still waiting for their manager
  const waitingOnManager = rows.filter((r) => r.pendingCount > 0);

  return (
    <>
      <div className="kpi-grid">
        <KpiCard label="Employees" value={rows.length} icon={<Users size={20} />} tone="primary"
          hint={`${percent}% submitted their objectives`} />
        <KpiCard label="Objectives submitted" value={objectives.length} icon={<CheckCircle2 size={20} />} tone="success"
          hint={`${approvedObjectives} approved so far`} />
        <KpiCard label="Waiting for approval" value={pendingObjectives} icon={<Clock size={20} />} tone="warning"
          hint={`from ${waitingOnManager.length} employee(s)`} />
        <KpiCard label="Rejected" value={rejectedObjectives} icon={<XCircle size={20} />} tone="danger"
          hint="need to be edited and sent again" />
      </div>

      <div className="dash-grid">
        <div className="dash-panel">
          <PanelHead title="Employees by status" />
          <StatusDonut data={countPeople(rows.map((r) => r.status))} emptyText="No employees yet." centerLabel="Employees" />
          <ProgressRow label="Submitted their objectives" value={submitted} total={rows.length} />
        </div>

        <div className="dash-panel">
          <PanelHead title="Employees by evaluation" />
          <StatusDonut data={evalStatusData} emptyText="No one has 3+ approved objectives to evaluate yet." centerLabel="In evaluation" />
          {evaluable.length > 0 && (
            <ProgressRow label="Evaluations completed" value={evaluationsDone} total={evaluable.length} />
          )}
        </div>

        <div className="dash-panel">
          <PanelHead title="Not submitted yet" count={notSubmitted.length}>
            <Link to="/performance/employees" className="dash-link">View all →</Link>
          </PanelHead>
          {notSubmitted.length === 0 && (
            <p className="muted-text">Everyone submitted their objectives.</p>
          )}
          <ul className="dash-list">
            {notSubmitted.slice(0, 6).map((r) => (
              <li key={r.id}>
                <div className="dash-person">
                  <Avatar name={r.name} />
                  <div>
                    {r.name}
                    <small>{r.department}</small>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {notSubmitted.length > 6 && (
            <p className="muted-text dash-more">+ {notSubmitted.length - 6} more</p>
          )}
        </div>
      </div>

      <div className="dash-grid">
        <div className="dash-panel">
          <PanelHead title="Submission by department" count={departments.length} />
          {departments.length === 0 && <p className="muted-text">No departments yet.</p>}
          {departments.map((d) => (
            <ProgressRow key={d.name} label={d.name} value={d.submitted} total={d.total} />
          ))}
        </div>

        <div className="dash-panel">
          <PanelHead title="Waiting on a manager" count={waitingOnManager.length} />
          {waitingOnManager.length === 0 && (
            <p className="muted-text">No objectives are waiting for approval.</p>
          )}
          <ul className="dash-list">
            {waitingOnManager.slice(0, 6).map((r) => (
              <li key={r.id}>
                <div className="dash-person">
                  <Avatar name={r.name} />
                  <div>
                    {r.name}
                    <small>{r.manager ? `Manager: ${r.manager}` : r.department}</small>
                  </div>
                </div>
                <span className="status-chip status-PendingApproval">{r.pendingCount} pending</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
