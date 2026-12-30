import { useEffect, useState } from 'react';
import { ClipboardList, CheckCircle2, PenLine, Star, Check, Layers, ClipboardCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getMyObjectives, getObjectiveCycle } from '../../api/objectivesApi';
import { getEvaluationDeadlineData } from '../../api/evaluationsApi';
import { mySelfAssessmentCard } from './deadlineStats';
import KpiCard from '../performance/KpiCard';
import VersionChip from '../performance/VersionChip';
import StatusDonut from './StatusDonut';
import PageSkeleton from '../../components/feedback/Skeleton';
import { PanelHead, ProgressRow } from './DashParts';
import { byStatus, versionOf } from './dashboardData';

// Employee dashboard: "am I on track, and what should I do next?"
export default function EmployeeDashboard() {
  const [objectives, setObjectives] = useState([]);
  const [cycle, setCycle] = useState(null); // { year, version, canRevise } — only for the version line
  const [deadlines, setDeadlines] = useState(null); // evaluation year: { year, windows, objectives }, for one card
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // runs once, after the first render
  useEffect(() => {
    async function load() {
      try {
        const [objectivesData, cycleData, windowsData] = await Promise.all([
          getMyObjectives(),
          getObjectiveCycle().catch(() => null),
          getEvaluationDeadlineData().catch(() => null),
        ]);
        setObjectives(objectivesData);
        setCycle(cycleData);
        setDeadlines(windowsData);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <PageSkeleton cards={4} panels={2} />;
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

  // average of the final ratings from the manager (1-5)
  const managerRatings = approved.map((o) => o.managerRating).filter((r) => r != null);
  const averageRating =
    managerRatings.length === 0
      ? '-'
      : (managerRatings.reduce((sum, r) => sum + r, 0) / managerRatings.length).toFixed(1);

  // where am I in this cycle? each step is done or not, the first "not done" is the current one
  const allApproved = objectives.length > 0 && objectives.every((o) => o.status === 'Approved');
  const steps = [
    { title: 'Objectives sent', done: submitted },
    { title: 'Approved by manager', done: allApproved },
    { title: 'Self-rated', done: allApproved && rated === approved.length },
    { title: 'Manager reviewed', done: allApproved && reviewed === approved.length },
    { title: 'Signed off', done: allApproved && approved.every((o) => o.evaluationStatus === 'Resolved') },
  ];
  const currentStep = steps.findIndex((st) => !st.done);
  const stepsDone = steps.filter((st) => st.done).length;

  // which version of my objectives this is, and whether I can still write a new one
  const version = Math.max(cycle?.version ?? versionOf(objectives), 1);
  const versionNote = cycle?.canRevise
    ? 'You can still revise them once'
    : version > 1 ? 'Revised version' : null;

  // the evaluation year's objectives: can be last year's while the Objectives page shows this year
  const assessmentCard = deadlines?.objectives?.length > 0 ? mySelfAssessmentCard(deadlines.objectives, deadlines.windows) : null;

  return (
    <>
      <div className="kpi-grid">
        <KpiCard label="My objectives" value={objectives.length} icon={<ClipboardList size={20} />} tone="primary"
          hint={objectives.length < 3 ? 'at least 3 are needed' : undefined} />
        <KpiCard label="Objectives version" value={objectives.length > 0 ? `Version ${version}` : '-'} icon={<Layers size={20} />} tone="primary"
          hint={[cycle?.year?.name, objectives.length === 0 ? 'no objectives yet' : versionNote?.toLowerCase() || 'first version'].filter(Boolean).join(' · ')} />
        <KpiCard label="Objectives status" value={objectivesStatus} icon={<CheckCircle2 size={20} />} tone="success"
          hint={submitted ? 'sent to your manager' : 'not sent yet'} />
        <KpiCard label="Objectives rated" value={`${rated} of ${approved.length}`} icon={<PenLine size={20} />} tone="warning"
          hint={`${reviewed} reviewed by your manager`} />
        <KpiCard label="Average rating" value={averageRating} icon={<Star size={20} />} tone="primary"
          hint={managerRatings.length > 0 ? 'out of 5, from your manager' : 'no final ratings yet'} />
        {assessmentCard && (
          <KpiCard label="Self-assessment" value={assessmentCard.value} icon={<ClipboardCheck size={20} />} tone={assessmentCard.tone}
            hint={assessmentCard.hint} />
        )}
      </div>

      <div className="dash-panel dash-journey">
        <PanelHead title="My evaluation progress">
          {objectives.length > 0 && (
            <VersionChip yearName={cycle?.year?.name} version={version} title={versionNote || undefined} />
          )}
          {objectives.length > 0 && versionNote && <span className="muted-text">{versionNote}</span>}
          <span className="muted-text">{stepsDone} of {steps.length} steps done</span>
        </PanelHead>
        <ol className="journey">
          {steps.map((st, i) => (
            <li key={st.title} className={st.done ? 'done' : i === currentStep ? 'current' : ''}>
              <span className="journey-dot">{st.done ? <Check size={14} /> : i + 1}</span>
              <span className="journey-title">{st.title}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="dash-grid">
        <div className="dash-panel">
          <PanelHead title="What should I do next?" count={todos.length} />
          {todos.length === 0 && <p className="muted-text">You are caught up.</p>}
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
          <PanelHead title="My objectives by status" />
          <StatusDonut data={byStatus(objectives)} emptyText="No objectives yet." centerLabel="Objectives" />
          {approved.length > 0 && <ProgressRow label="Rated by me" value={rated} total={approved.length} />}
        </div>

      </div>
    </>
  );
}
