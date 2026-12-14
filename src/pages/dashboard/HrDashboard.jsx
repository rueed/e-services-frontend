import { useEffect, useState } from 'react';
import { Users, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { getHrEmployees, getHrObjectives } from '../../api/hrApi';
import KpiCard from '../performance/KpiCard';
import StatusDonut from './StatusDonut';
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

const EVAL_STATUS_COLORS = {
  'Waiting for employee': '#94a3b8',
  'Pending review': '#3b82f6',
  'Awaiting sign-off': '#a855f7',
  'Re-evaluated': '#f59e0b',
  Approved: '#22c55e',
};

function countEvalStatus(statuses) {
  const counts = {};
  statuses.forEach((s) => { counts[s] = (counts[s] || 0) + 1; });
  return Object.entries(counts).map(([name, value]) => ({
    key: name, name, value, color: EVAL_STATUS_COLORS[name] || '#cbd5e1',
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

  const evalStatusData = countEvalStatus(rows.map((r) => r.evalStatus).filter(Boolean));

  return (
    <>
      <div className="kpi-grid">
        <KpiCard label="Employees" value={rows.length} icon={<Users size={20} />} tone="primary" />
        <KpiCard label="Objectives submitted" value={objectives.length} icon={<CheckCircle2 size={20} />} tone="success" />
        <KpiCard label="Waiting for approval" value={pendingObjectives} icon={<Clock size={20} />} tone="warning" />
        <KpiCard label="Rejected" value={rejectedObjectives} icon={<XCircle size={20} />} tone="danger" />
      </div>

      <div className="dash-grid">
        <div className="dash-panel">
          <h3>Employees by status</h3>
          <StatusDonut data={countPeople(rows.map((r) => r.status))} emptyText="No employees yet." />
          <p className="muted-text">
            {submitted} of {rows.length} employees submitted their objectives ({percent}%)
          </p>
          <div className="dash-progress">
            <span style={{ width: `${percent}%` }} />
          </div>
        </div>

        <div className="dash-panel">
          <h3>Employees by evaluation</h3>
          <StatusDonut data={evalStatusData} emptyText="No one has 3+ approved objectives to evaluate yet." />
        </div>

        <div className="dash-panel">
          <h3>Not submitted yet</h3>
          {notSubmitted.length === 0 && (
            <p className="muted-text">Everyone submitted their objectives.</p>
          )}
          <ul className="dash-list">
            {notSubmitted.slice(0, 8).map((r) => (
              <li key={r.id}>
                <div>
                  {r.name}
                  <small>{r.department}</small>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}