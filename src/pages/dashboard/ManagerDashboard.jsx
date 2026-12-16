import { evaluationStatus as evalStatusOf } from '../evaluations/evaluationStatus';
import { evalStatusColor } from './chartTheme';
import { useEffect, useState } from 'react';
import { Users, Clock, PenLine, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getTeamMembers, getTeamEvaluations } from '../../api/evaluationsApi';
import { getTeamObjectives } from '../../api/objectivesApi';
import KpiCard from '../performance/KpiCard';
import StatusDonut from './StatusDonut';
import PageSkeleton from '../../components/feedback/Skeleton';
import { Avatar, PanelHead, ProgressRow } from './DashParts';
import { countPeople, personStatus, personStatusName } from './dashboardData';




// statuses = ['Approved', 'Pending review', ...] -> StatusDonut's [{key, name, value, color}]
function countEvalStatus(statuses) {
  const counts = {};
  statuses.forEach((s) => {
    counts[s] = (counts[s] || 0) + 1;
  });
  return Object.entries(counts).map(([name, value]) => ({
    key: name,
    name,
    value,
    color: evalStatusColor(name),
  }));
}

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
        // only my current team: I may have evaluated people who left it
        setEvaluations(evaluationsData.filter((e) => membersData.some((m) => m.id === e.userId)));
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

  // one row per team member
  const rows = members.map((m) => {
    const own = objectives.filter((o) => o.userId === m.id);
    const approvedOwn = own.filter((o) => o.status === 'Approved');
    return {
      id: m.id,
      name: m.fullName,
      count: own.length,
      // how many of their objectives are waiting for my decision (objective approval)
      pendingCount: own.filter((o) => o.status === 'PendingApproval').length,
      status: personStatus(own),
      // approved objectives waiting for my review right now (first round or re-request)
      pendingReview: approvedOwn.filter((o) => o.evaluationStatus === 'PendingManagerReview').length,
      evalStatus: evalStatusOf(approvedOwn)?.text ?? null,
    };
  });

  const pending = rows.filter((r) => r.status === 'PendingApproval');
  // the whole batch moves together — count people waiting, not raw objectives
  const pendingApprovalPeople = rows.filter((r) => r.pendingCount > 0).length;
  const approvedCount = rows.filter((r) => r.status === 'Approved').length;
  const pendingReviewPeople = rows.filter((r) => r.pendingReview > 0).length;
  const averageScore =
    evaluations.length === 0
      ? '-'
      : (evaluations.reduce((sum, e) => sum + e.score, 0) / evaluations.length).toFixed(1);

  const evaluable = rows.filter((r) => r.evalStatus);
  const evaluationsDone = evaluable.filter((r) => ['Approved', 'Re-evaluated'].includes(r.evalStatus)).length;
  const evalStatusData = countEvalStatus(evaluable.map((r) => r.evalStatus));
  const notSubmittedPeople = rows.filter((r) => r.status === 'NotSubmitted').length;

  // "Needs your attention"
  const attention = [
    ...pending.map((r) => ({
      name: r.name,
      text: `${r.name} sent ${r.pendingCount} objective(s) for approval.`,
      to: '/performance/my-team',
      action: 'Review',
    })),
    ...rows
      .filter((r) => r.pendingReview > 0)
      .map((r) => ({
        name: r.name,
        text: `${r.name}: ${r.pendingReview} rating(s) waiting for your review.`,
        to: '/performance/team-evaluations',
        action: 'Review',
      })),
  ];

  return (
    <>
      <div className="kpi-grid">
        <KpiCard label="Team members" value={rows.length} icon={<Users size={20} />} tone="primary"
          hint={notSubmittedPeople > 0 ? `${notSubmittedPeople} haven't submitted yet` : 'Everyone submitted'} />
        <KpiCard label="Waiting for my approval" value={pendingApprovalPeople} icon={<Clock size={20} />} tone="warning"
          hint="employees with objectives to approve" />
        <KpiCard label="Ratings to review" value={pendingReviewPeople} icon={<PenLine size={20} />} tone="primary"
          hint="employees waiting for your review" />
        <KpiCard label="Average team score" value={averageScore} icon={<Star size={20} />} tone="success"
          hint={evaluations.length > 0 ? `out of 100 · ${evaluations.length} evaluation(s)` : 'no evaluations yet'} />
      </div>

      <div className="dash-grid">
        <div className="dash-panel">
          <PanelHead title="Needs your attention" count={attention.length} />
          {attention.length === 0 && <p className="muted-text">Nothing is waiting for you.</p>}
          <ul className="dash-list dash-todo">
            {attention.map((a) => (
              <li key={a.text}>
                <div className="dash-person">
                  <Avatar name={a.name} />
                  <span>{a.text}</span>
                </div>
                <Link to={a.to}>{a.action} →</Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="dash-panel">
          <PanelHead title="Team status" />
          <StatusDonut data={countPeople(rows.map((r) => r.status))} emptyText="No team members yet." centerLabel="Members" />
          <ProgressRow label="Objectives approved" value={approvedCount} total={rows.length} />
        </div>

        <div className="dash-panel">
          <PanelHead title="Evaluation status" />
          <StatusDonut
            data={evalStatusData}
            emptyText="No one has 3+ approved objectives to evaluate yet."
            centerLabel="In evaluation"
          />
          {evaluable.length > 0 && (
            <ProgressRow label="Evaluations completed" value={evaluationsDone} total={evaluable.length} />
          )}
        </div>
      </div>

      <div className="dash-grid">
        <div className="dash-panel">
          <PanelHead title="My team at a glance" count={rows.length}>
            <Link to="/performance/my-team" className="dash-link">Open my team →</Link>
          </PanelHead>
          {rows.length === 0 && <p className="muted-text">No team members yet.</p>}
          <ul className="dash-list dash-roster">
            {rows.map((r) => (
              <li key={r.id}>
                <div className="dash-person">
                  <Avatar name={r.name} />
                  <div>
                    {r.name}
                    <small>{r.count} objective(s)</small>
                  </div>
                </div>
                <div className="dash-roster-tags">
                  <span className={`status-chip status-${r.status}`}>{personStatusName(r.status)}</span>
                  {r.evalStatus && <span className={`badge ${r.evalStatus === 'Approved' ? 'badge-success' : 'badge-info'}`}>{r.evalStatus}</span>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
