import { evaluationStatus as evalStatusOf } from '../evaluations/evaluationStatus';
import { evalStatusColor } from './chartTheme';
import { useEffect, useState } from 'react';
import { Users, Clock, PenLine, Scale, ClipboardCheck, CalendarX, Hourglass, UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getEvaluationDeadlineData, getTeamMembers, getTeamRatingGap } from '../../api/evaluationsApi';
import { getTeamObjectives } from '../../api/objectivesApi';
import { teamDeadlineCounts } from './deadlineStats';
import KpiCard from '../performance/KpiCard';
import StatusDonut from './StatusDonut';
import PageSkeleton from '../../components/feedback/Skeleton';
import { Avatar, PanelHead, ProgressRow } from './DashParts';
import { countPeople, personStatus, personStatusName, versionOf } from './dashboardData';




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

// "Rating alignment" card: how far the manager's ratings are from the team's self-ratings
// (average |self - manager| on the 1-5 scale; an accepted rating counts as 0).
function ratingAlignment(gap) {
  if (!gap || gap.objectiveCount === 0 || gap.averageGap == null)
    return { value: '-', tone: 'primary', hint: 'Not enough data yet' };
  const based = `${gap.objectiveCount} objective${gap.objectiveCount === 1 ? '' : 's'}`;
  const value = <>{gap.averageGap.toFixed(1)}<span className="kpi-unit"> avg gap</span></>;
  if (gap.averageGap < 0.5) return { value, tone: 'success', hint: `Team mostly agrees with self-ratings · ${based}` };
  if (gap.averageGap < 1) return { value, tone: 'primary', hint: `Some ratings differ, worth a quick look · ${based}` };
  return { value, tone: 'warning', hint: `Frequent re-evaluations, worth checking in with your team · ${based}` };
}

// Manager dashboard: "who needs a decision from me?"
export default function ManagerDashboard() {
  const [members, setMembers] = useState([]);
  const [objectives, setObjectives] = useState([]); // my team, without drafts
  const [ratingGap, setRatingGap] = useState(null);
  const [deadlines, setDeadlines] = useState(null); // evaluation year: { year, windows, objectives }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // runs once, after the first render
  useEffect(() => {
    async function load() {
      try {
        const [membersData, objectivesData, gapData, windowsData] = await Promise.all([
          getTeamMembers(),
          getTeamObjectives(),
          // only one card depends on it: if it fails, that card says "Not enough data yet"
          getTeamRatingGap().catch(() => null),
          // only the deadline row depends on it: if it fails, the row is hidden
          getEvaluationDeadlineData(true).catch(() => null),
        ]);
        setDeadlines(windowsData);
        setMembers(membersData);
        setObjectives(objectivesData.filter((o) => o.status !== 'Draft'));
        setRatingGap(gapData);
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

  const assess = teamDeadlineCounts(deadlines?.objectives || [], deadlines?.windows);

  // one row per team member
  const rows = members.map((m) => {
    const own = objectives.filter((o) => o.userId === m.id);
    const approvedOwn = own.filter((o) => o.status === 'Approved');
    return {
      id: m.id,
      name: m.fullName,
      count: own.length,
      version: versionOf(own),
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
  const alignment = ratingAlignment(ratingGap);

  const evaluable = rows.filter((r) => r.evalStatus);
  const evaluationsDone = evaluable.filter((r) => ['Approved', 'Re-evaluated'].includes(r.evalStatus)).length;
  const evalStatusData = countEvalStatus(evaluable.map((r) => r.evalStatus));
  const notSubmittedPeople = rows.filter((r) => r.status === 'NotSubmitted').length;
  // objective versions: who has revised their objectives (version 2+)
  const withObjectives = rows.filter((r) => r.count > 0);
  const revisedPeople = withObjectives.filter((r) => r.version > 1).length;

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
        <KpiCard label="Rating alignment" value={alignment.value} icon={<Scale size={20} />} tone={alignment.tone}
          hint={alignment.hint} />
      </div>

      {assess && (
        <div className="kpi-grid">
          <KpiCard label="Self-assessments sent" value={`${assess.submitted} of ${assess.total}`} icon={<ClipboardCheck size={20} />} tone="success"
            hint={deadlines.year ? `${deadlines.year.name} self-assessment` : undefined} />
          <KpiCard label="Missed the deadline" value={assess.missed} icon={<CalendarX size={20} />} tone="danger"
            hint="no self-rating, you rate them alone" />
          <KpiCard label="Self-assessment pending" value={assess.pending} icon={<Hourglass size={20} />} tone="neutral"
            hint="can still rate" />
          <KpiCard label="Waiting for my rating" value={assess.waitingOnMe} icon={<UserCheck size={20} />} tone="warning"
            hint={assess.overdue > 0 ? `${assess.overdue} overdue, HR has been told` : 'employees with objectives to rate'} />
        </div>
      )}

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
          {withObjectives.length > 0 && (
            <ProgressRow label="Revised objectives (version 2+)" value={revisedPeople} total={withObjectives.length} />
          )}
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
                    <small>{r.count} objective(s){r.count > 0 && ` · version ${r.version}`}</small>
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
