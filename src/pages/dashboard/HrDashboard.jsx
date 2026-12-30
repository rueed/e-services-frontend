import { evaluationStatus as evalStatusOf } from '../evaluations/evaluationStatus';
import { evalStatusColor } from './chartTheme';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, CheckCircle2, Clock, XCircle, ClipboardCheck, CalendarX, UserCheck, AlertTriangle } from 'lucide-react';
import { getHrEmployees, getHrObjectives } from '../../api/hrApi';
import { getEvaluationSummary } from '../../api/evaluationsApi';
import KpiCard from '../performance/KpiCard';
import StatusDonut from './StatusDonut';
import PageSkeleton from '../../components/feedback/Skeleton';
import { Avatar, PanelHead, ProgressRow } from './DashParts';
import { countPeople, personStatus, versionOf } from './dashboardData';


// The department can come as text or as an object, so we read it in one place.
function departmentOf(employee) {
  const d = employee.department ?? employee.departmentName;
  return (typeof d === 'object' ? d?.name : d) || 'No department';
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
  const [assessment, setAssessment] = useState(null); // GET /evaluations/summary (deadline numbers)
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // runs once, after the first render
  useEffect(() => {
    async function load() {
      try {
        const [employeesData, objectivesData, summaryData] = await Promise.all([
          getHrEmployees(),
          getHrObjectives(),
          // only the deadline row depends on it: if it fails, the row is hidden
          getEvaluationSummary().catch(() => null),
        ]);
        setAssessment(summaryData?.windows && summaryData.total > 0 ? summaryData : null);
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

  if (loading) return <PageSkeleton cards={4} panels={3} />;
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
      hasObjectives: own.length > 0,
      version: versionOf(own),
      status: personStatus(own),
      evalStatus: evalStatusOf(own)?.text ?? null,
    };
  });

  const count = (status) => rows.filter((r) => r.status === status).length;
  const submitted = rows.length - count('NotSubmitted');
  const percent = rows.length === 0 ? 0 : Math.round((submitted / rows.length) * 100);
  const notSubmitted = rows.filter((r) => r.status === 'NotSubmitted');
  // objective versions: who has revised their objectives (version 2+)
  const withObjectives = rows.filter((r) => r.hasObjectives);
  const revisedPeople = withObjectives.filter((r) => r.version > 1).length;

  // the cards count objectives (not people)
  const pendingObjectives = objectives.filter((o) => o.status === 'PendingApproval').length;
  const rejectedObjectives = objectives.filter((o) => o.status === 'Rejected').length;

  const approvedObjectives = objectives.filter((o) => o.status === 'Approved').length;
  const evaluable = rows.filter((r) => r.evalStatus);
  const evaluationsDone = evaluable.filter((r) => ['Approved', 'Re-evaluated'].includes(r.evalStatus)).length;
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

      {assessment && (
        <div className="kpi-grid">
          <KpiCard label="Self-assessments sent" value={`${assessment.selfSubmitted} of ${assessment.total}`} icon={<ClipboardCheck size={20} />} tone="success"
            hint={assessment.selfPending > 0 ? `${assessment.selfPending} can still rate` : `${assessment.year.name} self-assessment`} />
          <KpiCard label="Missed self-assessment" value={assessment.selfMissed} icon={<CalendarX size={20} />} tone="danger"
            hint="the manager rates them alone" />
          <KpiCard label="Waiting on the manager" value={assessment.waitingOnManager} icon={<UserCheck size={20} />} tone="warning"
            hint={`${assessment.completed} completed`} />
          <KpiCard label="Manager overdue" value={assessment.managerOverdue} icon={<AlertTriangle size={20} />} tone="danger"
            hint="past the manager deadline, HR was notified" />
        </div>
      )}

      <div className="dash-grid">
        <div className="dash-panel">
          <PanelHead title="Employees by status" />
          <StatusDonut data={countPeople(rows.map((r) => r.status))} emptyText="No employees yet." centerLabel="Employees" />
          <ProgressRow label="Submitted their objectives" value={submitted} total={rows.length} />
          {withObjectives.length > 0 && (
            <ProgressRow label="Revised objectives (version 2+)" value={revisedPeople} total={withObjectives.length} />
          )}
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
            <Link to="/performance/employees" className="dash-link">View employees →</Link>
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
