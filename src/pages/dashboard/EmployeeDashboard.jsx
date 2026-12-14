import { useEffect, useState } from 'react';
import { ClipboardList, CheckCircle2, PenLine } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getMyObjectives } from '../../api/objectivesApi';
import KpiCard from '../performance/KpiCard';
import StatusDonut from './StatusDonut';
import { byStatus } from './dashboardData';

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
  const awaitingResponse = approved.filter((o) => o.evaluationStatus === 'AwaitingEmployeeResponse').length;
  const submitted = objectives.some((o) => o.status !== 'Draft');

    // the whole batch moves together, so show one status word instead of a raw count
  const objectivesStatus =
    objectives.length === 0
      ? '-'
      : objectives.every((o) => o.status === 'Approved')
        ? 'Approved'
        : objectives.every((o) => o.status === 'Rejected')
          ? 'Rejected'
          : objectives.every((o) => o.status === 'PendingApproval')
            ? 'Pending'
            : objectives.every((o) => o.status === 'Draft')
              ? 'Draft'
              : 'Mixed';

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
  if (awaitingResponse > 0) {
    todos.push({
      text: `Your manager re-evaluated ${awaitingResponse} objective(s) — sign off or ask for review.`,
      to: '/performance/evaluations',
      action: 'Respond',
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
        <KpiCard label="My objectives" value={objectives.length} icon={<ClipboardList size={20} />} tone="primary" />
        <KpiCard label="Objectives status" value={objectivesStatus} icon={<CheckCircle2 size={20} />} tone="success" />
        <KpiCard label="Objectives rated" value={`${rated} of ${approved.length}`} icon={<PenLine size={20} />} tone="warning" />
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
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}