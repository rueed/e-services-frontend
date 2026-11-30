import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getMyObjectives } from '../../api/objectivesApi';
import { getMyEvaluations } from '../../api/evaluationsApi';
import KpiCard from '../performance/KpiCard';
import StatusDonut from './StatusDonut';
import { BADGE, byStatus, statusName } from './dashboardData';

// Employee dashboard: "am I on track, and what should I do next?"
export default function EmployeeDashboard() {
  const [objectives, setObjectives] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // runs once, after the first render
  useEffect(() => {
    async function load() {
      try {
        const [objectivesData, evaluationsData] = await Promise.all([
          getMyObjectives(),
          getMyEvaluations(),
        ]);
        setObjectives(objectivesData);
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

  const approved = objectives.filter((o) => o.status === 'Approved');
  const written = approved.filter((o) => o.selfEvaluation).length;
  const commented = approved.filter((o) => o.managerComment).length;
  const submitted = objectives.some((o) => o.status !== 'Draft');
  // the list comes newest first, so the first one is the latest score
  const latestScore = evaluations.length > 0 ? evaluations[0].score : '-';

  // "What should I do next?" : simple rules, one line each
  const todos = [];
  if (!submitted) {
    todos.push({
      text:
        objectives.length === 0
          ? 'Create at least 3 objectives and send them for approval.'
          : 'Finish your drafts and send them for approval.',
      to: '/performance/objectives',
      action: 'Open objectives',
    });
  }
  if (objectives.some((o) => o.status === 'Rejected')) {
    todos.push({
      text: 'Your objectives were rejected. Edit them and send them again.',
      to: '/performance/objectives',
      action: 'Edit objectives',
    });
  }
  if (objectives.some((o) => o.status === 'PendingApproval')) {
    todos.push({
      text: 'Your objectives are waiting for your manager.',
      to: '/performance/objectives',
      action: 'View',
    });
  }
  if (approved.length - written > 0) {
    todos.push({
      text: `Write your evaluation for ${approved.length - written} approved objective(s).`,
      to: '/performance/objectives',
      action: 'Write evaluation',
    });
  }
   if (commented > 0) {
    todos.push({
      text: `Your manager commented on ${commented} objective(s).`,
      to: '/performance/objectives',
      action: 'Read',
    });
  }

  // the 5 nearest end dates
  const deadlines = [...objectives]
    .filter((o) => o.endDate)
    .sort((a, b) => new Date(a.endDate) - new Date(b.endDate))
    .slice(0, 5);

  // oldest first, so the line goes from left to right in time
  const trend = [...evaluations].reverse().map((e) => ({ period: e.period, score: e.score }));

  return (
    <>
      <div className="kpi-grid">
        <KpiCard label="My objectives" value={objectives.length} icon="≡" tone="primary" />
        <KpiCard label="Approved" value={approved.length} icon="✓" tone="success" />
        <KpiCard label="Self-evaluations written" value={`${written} of ${approved.length}`} icon="✎" tone="warning" />
        <KpiCard label="Latest score" value={latestScore} icon="★" tone="primary" />
      </div>

      <div className="dash-grid">
        <div className="dash-panel">
          <h3>What should I do next?</h3>
          {todos.length === 0 && <p className="muted-text">You are all caught up.</p>}
          <ul className="dash-list dash-todo">
            {todos.map((t) => (
              <li key={t.text}>
                <span>{t.text}</span>
                <Link to={t.to}>{t.action} →</Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="dash-panel">
          <h3>My objectives by status</h3>
          <StatusDonut data={byStatus(objectives)} emptyText="No objectives yet." />
        </div>
      </div>

      <div className="dash-grid">
        <div className="dash-panel">
          <h3>My score over time</h3>
          {trend.length === 0 && (
            <p className="muted-text">Your manager has not evaluated you yet.</p>
          )}
          {trend.length > 0 && (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="period" />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Line type="monotone" dataKey="score" stroke="#4c6fbf" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="dash-panel">
          <h3>Upcoming deadlines</h3>
          {deadlines.length === 0 && <p className="muted-text">Nothing here yet.</p>}
          <ul className="dash-list">
            {deadlines.map((o) => (
              <li key={o.id}>
                <div>
                  {o.title}
                  <small>Ends {new Date(o.endDate).toLocaleDateString()}</small>
                </div>
                <span className={BADGE[o.status] || 'badge'}>{statusName(o.status)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}