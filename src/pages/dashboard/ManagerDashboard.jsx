import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getTeamMembers, getTeamEvaluations } from '../../api/evaluationsApi';
import { getTeamObjectives } from '../../api/objectivesApi';
import KpiCard from '../performance/KpiCard';
import StatusDonut from './StatusDonut';
import { countPeople, personStatus } from './dashboardData';

// Manager dashboard: "who needs a decision from me?"
export default function ManagerDashboard() {
  const [members, setMembers] = useState([]);
  const [objectives, setObjectives] = useState([]); // my team, without drafts
  const [evaluations, setEvaluations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // runs once, after the first render
  useEffect(() => {
    async function load() {
      try {
        const [membersData, objectivesData, evaluationsData] = await Promise.all([
          getTeamMembers(),
          getTeamObjectives(),
          getTeamEvaluations(),
        ]);
        setMembers(membersData);
        setObjectives(objectivesData.filter((o) => o.status !== 'Draft'));
        setEvaluations(evaluationsData);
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

  // one row per team member
  const rows = members.map((m) => {
    const own = objectives.filter((o) => o.userId === m.id);
    return {
      id: m.id,
      name: m.fullName,
      count: own.length,
      // how many of their objectives are waiting for my decision
      pendingCount: own.filter((o) => o.status === 'PendingApproval').length,
      status: personStatus(own),
      // approved objectives where the employee wrote an evaluation and I did not comment yet
      waitingComment: own.filter((o) => o.status === 'Approved' && o.selfEvaluation && !o.managerComment).length,
    };
  });

  const pending = rows.filter((r) => r.status === 'PendingApproval');
  // we count objectives, not people (3 objectives sent together = 3)
  const pendingObjectives = rows.reduce((sum, r) => sum + r.pendingCount, 0);
  const approvedCount = rows.filter((r) => r.status === 'Approved').length;
  const commentWaiting = rows.reduce((sum, r) => sum + r.waitingComment, 0);
  const percent = rows.length === 0 ? 0 : Math.round((approvedCount / rows.length) * 100);
  const averageScore =
    evaluations.length === 0
      ? '-'
      : (evaluations.reduce((sum, e) => sum + e.score, 0) / evaluations.length).toFixed(1);

  // "Needs your attention"
  const attention = [
    ...pending.map((r) => ({
      text: `${r.name} sent ${r.pendingCount} objective(s) for approval.`,
      to: '/performance/my-team',
      action: 'Review',
    })),
    ...rows
      .filter((r) => r.waitingComment > 0)
      .map((r) => ({
        text: `${r.name}: ${r.waitingComment} evaluation(s) waiting for your comment.`,
        to: '/performance/team-evaluations',
        action: 'Comment',
      })),
  ];

  return (
    <>
      <div className="kpi-grid">
        <KpiCard label="Team members" value={rows.length} icon="☰" tone="primary" />
        <KpiCard label="Waiting for my approval" value={pendingObjectives} icon="…" tone="warning" />
        <KpiCard label="Evaluations to comment" value={commentWaiting} icon="✎" tone="primary" />
        <KpiCard label="Average team score" value={averageScore} icon="★" tone="success" />
      </div>

      <div className="dash-grid">
        <div className="dash-panel">
          <h3>Needs your attention</h3>
          {attention.length === 0 && <p className="muted-text">Nothing is waiting for you.</p>}
          <ul className="dash-list dash-todo">
            {attention.map((a) => (
              <li key={a.text}>
                <span>{a.text}</span>
                <Link to={a.to}>{a.action} →</Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="dash-panel">
          <h3>Team status</h3>
          <StatusDonut data={countPeople(rows.map((r) => r.status))} emptyText="No team members yet." />
          <p className="muted-text">
            {approvedCount} of {rows.length} employees approved
          </p>
          <div className="dash-progress">
            <span style={{ width: `${percent}%` }} />
          </div>
        </div>
      </div>
    </>
  );
}