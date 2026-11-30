import { useEffect, useState } from 'react';
import { getHrEmployees, getHrObjectives } from '../../api/hrApi';
import KpiCard from '../performance/KpiCard';
import StatusDonut from './StatusDonut';
import { countPeople, personStatus } from './dashboardData';

// The department can come as text or as an object, so we read it in one place.
function departmentOf(employee) {
  const d = employee.department ?? employee.departmentName;
  return (typeof d === 'object' ? d?.name : d) || 'No department';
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
  const rows = employees.map((e) => ({
    id: e.id,
    name: e.fullName,
    department: departmentOf(e),
    status: personStatus(objectives.filter((o) => o.userId === e.id)),
  }));

  const count = (status) => rows.filter((r) => r.status === status).length;
  const submitted = rows.length - count('NotSubmitted');
  const percent = rows.length === 0 ? 0 : Math.round((submitted / rows.length) * 100);
  const notSubmitted = rows.filter((r) => r.status === 'NotSubmitted');

  // the cards count objectives (not people)
  const pendingObjectives = objectives.filter((o) => o.status === 'PendingApproval').length;
  const rejectedObjectives = objectives.filter((o) => o.status === 'Rejected').length;

  return (
    <>
      <div className="kpi-grid">
        <KpiCard label="Employees" value={rows.length} icon="☰" tone="primary" />
        <KpiCard label="Objectives submitted" value={objectives.length} icon="✓" tone="success" />
        <KpiCard label="Waiting for approval" value={pendingObjectives} icon="…" tone="warning" />
        <KpiCard label="Rejected" value={rejectedObjectives} icon="✕" tone="danger" />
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