import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getMyObjectives } from '../../api/objectivesApi';
import KpiCard from '../performance/KpiCard';
import StatusDonut from './StatusDonut';
import { BADGE, byStatus, statusName } from './dashboardData';

// Employee dashboard: "am I on track, and what should I do next?"
export default function EmployeeDashboard() {
  const [objectives, setObjectives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // runs once, after the first render
  useEffect(() => {
    async function load() {
      try {
        const objectivesData = await getMyObjectives();
        setObjectives(objectivesData);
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
  const rated = approved.filter((o) => o.selfRating != null).length;
  const reviewed = approved.filter((o) => o.managerRating != null).length;
  const submitted = objectives.some((o) => o.status !== 'Draft');

  // the final rating of the most recently reviewed objective, if any
  const reviewedObjectives = approved.filter((o) => o.managerRating != null);
  const latestRating = reviewedObjectives.length > 0
    ? reviewedObjectives[reviewedObjectives.length - 1].managerRating
    : '-';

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
  if (approved.length - rated > 0) {
    todos.push({
      text: `Rate ${approved.length - rated} approved objective(s).`,
      to: '/performance/evaluations',
      action: 'Rate objectives',
    });
  }
  if (reviewed > 0) {
    todos.push({
      text: `Your manager reviewed ${reviewed} of your rating(s).`,
      to: '/performance/evaluations',
      action: 'View',
    });
  }

  // the 5 nearest end dates
  const deadlines = [...objectives]
    .filter((o) => o.endDate)
    .sort((a, b) => new Date(a.endDate) - new Date(b.endDate))
    .slice(0, 5);

  return (
    <>
      <div className="kpi-grid">
        <KpiCard label="My objectives" value={objectives.length} icon="≡" tone="primary" />
        <KpiCard label="Approved" value={approved.length} icon="✓" tone="success" />
        <KpiCard label="Objectives rated" value={`${rated} of ${approved.length}`} icon="✎" tone="warning" />
        <KpiCard label="Latest rating" value={latestRating === '-' ? '-' : `${latestRating} / 5`} icon="★" tone="primary" />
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