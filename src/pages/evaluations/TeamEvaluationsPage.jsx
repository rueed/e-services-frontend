import { evaluationStatus, MIN_OBJECTIVES } from './evaluationStatus';
import HistoryButton from './HistoryDrawer';
import PageHeader from '../../components/PageHeader';
import VersionChip, { VersionTag } from '../performance/VersionChip';
import { versionOf } from '../dashboard/dashboardData';
import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getEvaluationWindows, getTeamEvaluationObjectives, getTeamMembers, replyToReview, reviewObjectiveRating } from '../../api/evaluationsApi';
import { EvaluationWindowsBanner, SelfMissedFlag } from './EvaluationDeadlines';
import { isSelfMissed } from './selfMissed';
import { formatDate } from '../objectives/objectiveRules';
import RatingPicker from '../../components/RatingPicker';
import ObjectiveEvaluation from './ObjectiveEvaluation';
import './evaluations.css';
import { EVAL_STATUSES, axisProps, barProps, gridProps, legendProps, tooltipProps } from '../dashboard/chartTheme';
import '../people/people.css';
import '../objectives/objectives.css';
import KpiCard from '../performance/KpiCard';
import { Avatar } from '../dashboard/DashParts';
import { ratingLabel } from '../../components/ratingScale';
import { Users, PenLine, Hourglass, CheckCircle2, Star, BellRing, ChevronRight, Check, RefreshCw, Download, Send } from 'lucide-react';
import { downloadCsv } from '../../utils/exportCsv';
import PageSkeleton from '../../components/feedback/Skeleton';
import { useToast } from '../../components/feedback/toastContext';
import { useKeptState } from '../../hooks/useKeptState.js';



// average of a list of ratings, or null when there are none
function average(values) {
  const list = values.filter((v) => v != null);
  return list.length === 0 ? null : list.reduce((sum, v) => sum + v, 0) / list.length;
}

// the tabs above the table
const TABS = [
  { key: 'All', name: 'All' },
  { key: 'Pending review', name: 'Waiting for review' },
  { key: 'Awaiting sign-off', name: 'Awaiting sign-off' },
  { key: 'Done', name: 'Completed' },
  { key: 'NotReady', name: 'Not ready' },
];
function tabOf(row) {
  if (!row.evalStatus) return 'NotReady';
  if (row.evalStatus.text === 'Approved' || row.evalStatus.text === 'Re-evaluated') return 'Done';
  return row.evalStatus.text;
}


// when this person last did something: the newest change on any of their objectives
function lastActivity(list) {
  return list.reduce((max, o) => Math.max(max, new Date(o.updatedAt || o.createdAt).getTime() || 0), 0);
}

// HR's deadlines on one employee: objectives the manager has to rate alone (the employee
// missed the self-assessment deadline), and whether the manager is past their own window.
function deadlineState(objectives, windows) {
  const alone = objectives.filter((o) => o.evaluationStatus === 'NotRated' && isSelfMissed(o, windows));
  return {
    alone,
    missed: objectives.some((o) => isSelfMissed(o, windows)),
    overdue: Boolean(windows?.managerClosed) && objectives.length > 0 && objectives.some((o) => o.managerRating == null),
  };
}

// objectives to rate alone need the manager, like a review: same status and tab
function withDeadlines(status, deadline) {
  return status && deadline.alone.length > 0 ? { text: 'Pending review', cls: 'badge-info' } : status;
}

function DeadlineBadges({ deadline }) {
  return (
    <>
      {deadline.missed && <span className="badge badge-danger" title="The employee did not self-rate before the deadline">Missed deadline</span>}
      {deadline.overdue && <span className="badge badge-danger" title="Past the manager deadline, HR was notified">Overdue</span>}
    </>
  );
}

// Popup content: one employee's objectives.
// - "pending": self-rated, waiting on the manager's review (first round, or after the
//   employee asked for another look) — manager can Approve all, or Re-evaluate the whole
//   batch at once with ONE shared comment (the same "treat it as one batch" rule used
//   everywhere else: rate together, send together, approve together).
//   The manager decides once: after approve or re-evaluate the rating is final. When the
//   employee asks for review again, the manager can only reply with a message.
//   (The backend refuses a second decision too.)
// - "awaitingEmployee": manager approved or re-evaluated, waiting on the employee's
//   sign-off or review request — read-only for the manager.
// - "resolved": done (approved, or employee signed off).
function TeamMemberEvaluations({ employee, objectives, windows, onChanged }) {
  // hooks first, always — even for the "not enough objectives yet" early return below
  const [reEvaluating, setReEvaluating] = useKeptState(`evaluations.member.${employee.id}.reEvaluating`, false);
  const [picks, setPicks] = useKeptState(`evaluations.member.${employee.id}.picks`, {}); // { [objectiveId]: number } manager's new rating
  const [reEvalComment, setReEvalComment] = useKeptState(`evaluations.member.${employee.id}.reEvalComment`, ''); // one shared comment for the whole batch
  const [reply, setReply] = useKeptState(`evaluations.member.${employee.id}.reply`, ''); // later rounds: reply to the review request
  // the employee missed the self-assessment deadline: the manager's own ratings and one optional comment
  const [alonePicks, setAlonePicks] = useKeptState(`evaluations.member.${employee.id}.alonePicks`, {});
  const [aloneComment, setAloneComment] = useKeptState(`evaluations.member.${employee.id}.aloneComment`, '');
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState(null);
  const toast = useToast();

  if (objectives.length < MIN_OBJECTIVES) {
    return (
      <div className="employee-details">
        <div className="popup-head">
          <div className="popup-person">
            <Avatar name={employee.fullName} />
            <div>
              <h3>{employee.fullName}</h3>
              {employee.email && <small className="muted">{employee.email}</small>}
            </div>
          </div>
        </div>
        <p className="muted-text">
          This employee doesn't have at least {MIN_OBJECTIVES} approved objectives yet.
        </p>
      </div>
    );
  }

  const pending = objectives.filter((o) => o.evaluationStatus === 'PendingManagerReview');
  const awaitingEmployee = objectives.filter((o) => o.evaluationStatus === 'AwaitingEmployeeResponse');
  const deadline = deadlineState(objectives, windows);
  const alone = deadline.alone; // NotRated after the self deadline: the manager rates these alone
  const resolved = objectives.filter((o) => o.evaluationStatus === 'Resolved' || (o.evaluationStatus === 'NotRated' && !alone.includes(o)));
  const alonePicked = alone.filter((o) => alonePicks[o.id] != null).length;

  const overallStatus = withDeadlines(evaluationStatus(objectives), deadline) || { text: 'No objectives', cls: 'badge-info' };

  // one shared employee message, if any of the pending objectives were sent back
  // with "Ask for review" (a single action applies the same message to the whole batch)
  const batchReviewMessage = pending.find((o) => o.employeeReviewMessage)?.employeeReviewMessage;
  // one shared manager comment for the "awaiting employee" batch (set by a single
  // Re-evaluate action, so it's the same across every objective in it)
  const batchManagerComment = awaitingEmployee.find((o) => o.managerComment)?.managerComment;
  // same batch-comment rule for the "resolved" section — a re-evaluated-then-signed-off
  // batch still shares one manager comment, so show it once instead of per card
  const batchResolvedComment = resolved.find((o) => o.managerComment)?.managerComment;

  const selfAvg = average(objectives.map((o) => o.selfRating));
  const managerAvg = average(objectives.map((o) => o.managerRating));
  const changedCount = pending.filter((o) => picks[o.id] != null && picks[o.id] !== o.selfRating).length;
  // the rating is final once the manager has decided: answer a review request with a reply
  const isLaterRound = pending.some((o) => o.managerRating != null);
  const batchReply = awaitingEmployee.find((o) => o.managerReply)?.managerReply;
  const batchResolvedReply = resolved.find((o) => o.managerReply)?.managerReply;

  function pick(objectiveId, value) {
    setPicks((p) => ({ ...p, [objectiveId]: value }));
  }

  async function handleApproveAll() {
    setSaving(true);
    setNote(null);
    try {
      await Promise.all(pending.map((o) => reviewObjectiveRating(o.id, null)));
      toast(`${employee.fullName}'s ratings approved. Waiting for them to sign off.`);
      toast('An email was sent to the employee.');
      await onChanged();
    } catch (err) {
      setNote({ text: err.message, isError: true });
    } finally {
      setSaving(false);
    }
  }

  // later rounds: keep the rating and reply to the employee's review request
  async function handleKeepAndReply() {
    const text = reply.trim();
    if (!text) {
      setNote({ text: 'Write a reply to the employee.', isError: true });
      return;
    }
    setSaving(true);
    setNote(null);
    try {
      await Promise.all(pending.map((o) => replyToReview(o.id, text)));
      setReply('');
      toast(`Reply sent to ${employee.fullName}. The ratings stay the same.`);
      toast('An email was sent to the employee.');
      await onChanged();
    } catch (err) {
      setNote({ text: err.message, isError: true });
    } finally {
      setSaving(false);
    }
  }

  // the employee missed the self deadline: the manager rates these objectives alone, together
  async function handleSendAlone() {
    if (alonePicked < alone.length) {
      setNote({ text: 'Rate every objective before sending.', isError: true });
      return;
    }
    setSaving(true);
    setNote(null);
    try {
      const comment = aloneComment.trim() || null;
      await Promise.all(alone.map((o) => reviewObjectiveRating(o.id, alonePicks[o.id], comment)));
      setAlonePicks({});
      setAloneComment('');
      toast(`Ratings sent to ${employee.fullName}. Waiting for them to sign off.`);
      toast('An email was sent to the employee.');
      await onChanged();
    } catch (err) {
      setNote({ text: err.message, isError: true });
      await onChanged();
    } finally {
      setSaving(false);
    }
  }

  // start from the current ratings, so every objective has one and the whole batch is sent
  function startReEvaluation() {
    setPicks(Object.fromEntries(pending.map((o) => [o.id, o.managerRating ?? o.selfRating])));
    setNote(null);
    setReEvaluating(true);
  }

  async function handleSendReEvaluation() {
    if (changedCount === 0) {
      setNote({ text: 'Change at least one rating, or cancel and approve them as they are.', isError: true });
      return;
    }
    const comment = reEvalComment.trim();
    if (!comment) {
      setNote({ text: 'Write a comment explaining the re-evaluation.', isError: true });
      return;
    }
    setSaving(true);
    setNote(null);
    try {
      await Promise.all(pending.map((o) => reviewObjectiveRating(o.id, picks[o.id], comment)));
      setPicks({});
      setReEvalComment('');
      setReEvaluating(false);
      toast(`Re-evaluation sent to ${employee.fullName}.`);
      toast('An email was sent to the employee.');
      await onChanged();
    } catch (err) {
      setNote({ text: err.message, isError: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="employee-details">
      <div className="popup-head">
        <div className="title-row">
          <div className="popup-person">
            <Avatar name={employee.fullName} />
            <div>
              <h3>{employee.fullName}</h3>
              {employee.email && <small className="muted">{employee.email}</small>}
            </div>
          </div>
          <span className={`badge ${overallStatus.cls}`}>{overallStatus.text}</span>
          <DeadlineBadges deadline={deadline} />
          <VersionChip objectives={objectives} />
          <HistoryButton userId={employee.id} employeeName={employee.fullName} style={{ marginLeft: 'auto' }} />
        </div>
      </div>

      <div className="team-eval-averages">
        <div>
          <span>Employee's average</span>
          <strong>{selfAvg != null ? selfAvg.toFixed(1) : '-'}</strong>
          <small>{selfAvg != null ? ratingLabel(selfAvg) : 'not rated yet'}</small>
        </div>
        <div>
          <span>Your average</span>
          <strong>{managerAvg != null ? managerAvg.toFixed(1) : '-'}</strong>
          <small>{managerAvg != null ? ratingLabel(managerAvg) : 'not reviewed yet'}</small>
        </div>
        <div>
          <span>Objectives</span>
          <strong>{objectives.length}</strong>
          <small>{pending.length + alone.length > 0 ? `${pending.length + alone.length} waiting for you` : 'nothing waiting'}</small>
        </div>
      </div>

      {objectives.length === 0 && <p className="muted">No approved objectives yet.</p>}

      {deadline.overdue && (
        <p className="eval-note error-text">
          Your evaluation window closed on {formatDate(windows.managerEnd)}. You can still rate; HR has been told it is late.
        </p>
      )}

      {alone.length > 0 && (
        <>
          <h3>Rate alone</h3>
          <SelfMissedFlag text={windows?.selfMissedMessage} />
          <div className="slots-grid">
            {alone.map((o, i) => (
              <div className="card objective-form popup-obj" key={o.id}>
                <div className="eval-card-head">
                  <span className="slot-number">{i + 1}</span>
                  <h2>{o.title}</h2>
                </div>
                {o.description && <p className="eval-desc">{o.description}</p>}
                <div className="rating-row">
                  <strong>Your rating</strong>
                  <RatingPicker value={alonePicks[o.id] || null} onChange={(v) => setAlonePicks((p) => ({ ...p, [o.id]: v }))} />
                </div>
              </div>
            ))}
          </div>
          <div className="popup-review">
            <p className="popup-review-title">
              <strong>Your ratings</strong>
              <span className="muted">
                Rate every objective ({alonePicked} of {alone.length} done). They are sent together, then the employee signs off or asks for review.
              </span>
            </p>
            <div className="eval-page-actions">
              <textarea
                className="eval-comment-input"
                placeholder="Comment for the employee (optional, applies to the whole batch)"
                value={aloneComment}
                onChange={(e) => setAloneComment(e.target.value)}
              />
              <button className="btn-primary" type="button" disabled={saving || alonePicked < alone.length} onClick={handleSendAlone}>
                <Send size={15} /> {saving ? 'Sending...' : 'Send ratings'}
              </button>
              {pending.length === 0 && note && <p className={`eval-note ${note.isError ? 'error-text' : 'ok'}`}>{note.text}</p>}
            </div>
          </div>
        </>
      )}

      {batchReviewMessage && (
        <p className="eval-note eval-batch-comment">
          <strong>Employee asked for review:</strong> {batchReviewMessage}
        </p>
      )}

      <div className="slots-grid">
        {pending.map((o, i) => (
          <div className="card objective-form popup-obj" key={o.id}>
            <div className="eval-card-head">
              <span className="slot-number">{i + 1}</span>
              <h2>{o.title}</h2>
            </div>
            {o.description && <p className="eval-desc">{o.description}</p>}
            <div className="rating-row">
              <strong>Employee rating</strong>
              <RatingPicker value={o.selfRating} readOnly />
            </div>
            {isLaterRound && o.managerRating != null && (
              <div className="rating-row rating-final">
                <strong>Your rating (final)</strong>
                <RatingPicker value={o.managerRating} readOnly />
              </div>
            )}
            {reEvaluating && (
              <div className="rating-row">
                <strong>New rating</strong>
                <RatingPicker value={picks[o.id] || null} onChange={(v) => pick(o.id, v)} />
              </div>
            )}
            {reEvaluating && picks[o.id] != null && picks[o.id] !== o.selfRating && (
              <p className={`rating-diff ${picks[o.id] > o.selfRating ? 'up' : 'down'}`}>
                Changed from {o.selfRating} to {picks[o.id]} ({ratingLabel(picks[o.id])}).
              </p>
            )}
          </div>
        ))}
      </div>

      {pending.length > 0 && (
        <div className="popup-review">
          <p className="popup-review-title">
            <strong>Your decision</strong>
            <span className="muted">
              {isLaterRound
                ? 'The employee asked for another review. Your rating is final, so you can only reply to them. It applies to them together.'
                : reEvaluating
                ? `Change the ratings you disagree with (${changedCount} different from the employee's), then explain why. They are sent together.`
                : 'Approve the employee\'s ratings as they are, or re-evaluate them. It applies to them together.'}
            </span>
          </p>
        <div className="eval-page-actions">
          {isLaterRound && (
            <>
              <textarea
                className="eval-comment-input"
                placeholder="Reply to the employee (required, applies to the whole batch)"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
              <button className="btn-primary" type="button" disabled={saving} onClick={handleKeepAndReply}>
                <Send size={15} /> {saving ? 'Sending...' : 'Send reply'}
              </button>
            </>
          )}
          {!isLaterRound && !reEvaluating && (
            <>
              <button className="btn-primary" type="button" disabled={saving} onClick={handleApproveAll}>
                <Check size={16} /> Approve as-is
              </button>
              <button
                className="btn-secondary"
                type="button"
                disabled={saving}
                onClick={startReEvaluation}
              >
                <RefreshCw size={15} /> Re-evaluate
              </button>
            </>
          )}
          {!isLaterRound && reEvaluating && (
            <>
              <textarea
                className="eval-comment-input"
                placeholder="Comment explaining the re-evaluation (required, applies to the whole batch)"
                value={reEvalComment}
                onChange={(e) => setReEvalComment(e.target.value)}
              />
              <button className="btn-primary" type="button" disabled={saving} onClick={handleSendReEvaluation}>
                {saving ? 'Sending...' : 'Send'}
              </button>
              <button
                className="btn-secondary"
                type="button"
                onClick={() => {
                  setReEvaluating(false);
                  setPicks({});
                  setReEvalComment('');
                }}
              >
                Cancel
              </button>
            </>
          )}
          {note && <p className={`eval-note ${note.isError ? 'error-text' : 'ok'}`}>{note.text}</p>}
        </div>
        </div>
      )}

      {awaitingEmployee.length > 0 && (
        <>
          <h3>Waiting on the employee's response</h3>
          {batchManagerComment && (
            <p className="eval-note eval-batch-comment">
              <strong>Manager's comment:</strong> {batchManagerComment}
            </p>
          )}
          {batchReply && (
            <p className="eval-note eval-batch-comment">
              <strong>Your reply:</strong> {batchReply}
            </p>
          )}
          <div className="slots-grid">
            {awaitingEmployee.map((o, i) => (
              <div className="card objective-form popup-obj" key={o.id}>
                <div className="eval-card-head">
                  <span className="slot-number">{i + 1}</span>
                  <h2>{o.title}</h2>
                </div>
                {o.description && <p className="eval-desc">{o.description}</p>}
                <ObjectiveEvaluation objective={o} mode="manager" hideManagerComment hideManagerReply />
              </div>
            ))}
          </div>
        </>
      )}

      {resolved.length > 0 && (
        <>
          {batchResolvedComment && (
            <p className="eval-note eval-batch-comment">
              <strong>Manager's comment:</strong> {batchResolvedComment}
            </p>
          )}
          {batchResolvedReply && (
            <p className="eval-note eval-batch-comment">
              <strong>Your reply:</strong> {batchResolvedReply}
            </p>
          )}
          <div className="slots-grid">
            {resolved.map((o, i) => (
              <div className="card objective-form popup-obj" key={o.id}>
                <div className="eval-card-head">
                  <span className="slot-number">{i + 1}</span>
                  <h2>{o.title}</h2>
                </div>
                {o.description && <p className="eval-desc">{o.description}</p>}
                <ObjectiveEvaluation objective={o} mode="manager" hideManagerComment hideManagerReply />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// Manager view: who needs their rating reviewed? Click a row to open the popup.
function TeamEvaluationsPage() {
  const [members, setMembers] = useState([]);
  const [objectives, setObjectives] = useState([]); // approved objectives of my team
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null); // the employee whose popup is open
  const [search, setSearch] = useKeptState('evaluations.team.search', ''); // filters the table by name or email
  const [tab, setTab] = useKeptState('evaluations.team.tab', 'All');
  const [deadlines, setDeadlines] = useState(null); // GET /evaluations/windows: { year, windows }

  // freeze the page behind the popup so it can't be scrolled while it's open
  useEffect(() => {
    document.body.style.overflow = openId != null ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [openId]);

  // Esc closes the popup
  useEffect(() => {
    if (openId == null) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpenId(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [openId]);

  async function loadAll() {
    try {
      const [membersData, objectivesData, windowsData] = await Promise.all([
        getTeamMembers(),
        // the evaluation year's objectives (may be a year that already ended)
        getTeamEvaluationObjectives(),
        // only the window banner and the deadline badges depend on it
        getEvaluationWindows().catch(() => null),
      ]);
      setDeadlines(windowsData);
      setMembers(membersData);
      setObjectives(objectivesData.filter((o) => o.status === 'Approved'));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // runs once, after the first render
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAll();
  }, []);

  if (loading) {
    return (
      <div className="page team-eval-page">
        <PageHeader section="Performance" title="Team Evaluations" />
        <PageSkeleton cards={5} panels={1} />
      </div>
    );
  }

  // one row per team member
  const rows = members.map((m) => {
    // keep the order the employee created them in (the API sends newest first)
    const own = objectives
      .filter((o) => o.userId === m.id)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt) || a.id - b.id);
    const deadline = deadlineState(own, deadlines?.windows);
    return {
      member: m,
      own,
      deadline,
      latest: lastActivity(own),
      // objectives to rate alone (missed self deadline) wait for the manager too
      waiting: own.filter((o) => o.evaluationStatus === 'PendingManagerReview').length + deadline.alone.length,
      evalStatus: withDeadlines(evaluationStatus(own), deadline),
      selfAvg: average(own.map((o) => o.selfRating)),
      managerAvg: average(own.map((o) => o.managerRating)),
    };
  });

  const countTab = (key) => (key === 'All' ? rows.length : rows.filter((r) => tabOf(r) === key).length);
  const query = search.trim().toLowerCase();
  const visibleRows = rows
    .filter((r) => tab === 'All' || tabOf(r) === tab)
    .filter((r) => !query || `${r.member.fullName || ''} ${r.member.email || ''}`.toLowerCase().includes(query))
    // whoever did something most recently first
    .sort((a, b) => b.latest - a.latest);

  function handleExport() {
    const fmt = (v) => (v != null ? v.toFixed(1) : '');
    downloadCsv(
      'team-evaluations',
      ['Employee', 'Email', 'Approved objectives', 'Version', 'Employee avg', 'Your avg', 'Evaluation', 'Waiting for review'],
      visibleRows.map((r) => [
        r.member.fullName, r.member.email, r.own.length, versionOf(r.own) || '', fmt(r.selfAvg), fmt(r.managerAvg),
        r.evalStatus?.text || 'Not ready', r.waiting,
      ]),
    );
  }

  const evaluable = rows.filter((r) => r.evalStatus);
  const waitingPeople = rows.filter((r) => r.waiting > 0).length;
  const teamAvg = average(objectives.map((o) => o.managerRating));
  const opened = rows.find((r) => r.member.id === openId);

  // chart data: one bar per team member who has 3+ approved objectives
  const chartData = evaluable.map((r) => {
    const item = { label: r.member.fullName };
    EVAL_STATUSES.forEach((s) => {
      item[s.name] = r.evalStatus.text === s.key ? 1 : 0;
    });
    return item;
  });

  return (
    <div className="page team-eval-page">
      <PageHeader section="Performance" title="Team Evaluations" description="Open an employee to review their objective ratings." />
      <EvaluationWindowsBanner windows={deadlines?.windows} year={deadlines?.year} />

      {error && <p className="error-text">{error}</p>}

      {rows.length > 0 && (
        <div className="kpi-grid">
          <KpiCard label="Team members" value={rows.length} icon={<Users size={20} />} tone="primary"
            hint={`${evaluable.length} ready to be evaluated`} />
          <KpiCard label="Ratings to review" value={waitingPeople} icon={<PenLine size={20} />} tone="warning"
            hint="employees waiting for you" />
          <KpiCard label="Awaiting sign-off" value={countTab('Awaiting sign-off')} icon={<Hourglass size={20} />} tone="neutral"
            hint="waiting for the employee" />
          <KpiCard label="Completed" value={countTab('Done')} icon={<CheckCircle2 size={20} />} tone="success"
            hint="evaluations finished" />
          <KpiCard label="Team average" value={teamAvg != null ? teamAvg.toFixed(1) : '-'} icon={<Star size={20} />} tone="primary"
            hint={teamAvg != null ? ratingLabel(teamAvg) : 'no ratings yet'} />
        </div>
      )}

      {waitingPeople > 0 && tab !== 'Pending review' && (
        <div className="team-banner">
          <span className="team-banner-icon"><BellRing size={20} /></span>
          <div>
            <strong>{waitingPeople} employee(s) are waiting for your review.</strong>
            <p>Open an employee to approve their ratings or re-evaluate them.</p>
          </div>
          <button type="button" onClick={() => setTab('Pending review')}>Show them</button>
        </div>
      )}

      <div className="dash-panel" style={{ marginBottom: 16 }}>
        <h3>Evaluation status per employee</h3>
        {evaluable.length === 0 ? (
          <p className="muted-text">No one has 3+ approved objectives to evaluate yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartData}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis allowDecimals={false} {...axisProps} />
              <Tooltip {...tooltipProps} />
              <Legend {...legendProps} />
              {EVAL_STATUSES.map((s) => (
                <Bar key={s.key} dataKey={s.name} stackId="eval" fill={s.color} {...barProps} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="people-toolbar">
        <div className="people-tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`people-tab ${tab === t.key ? 'active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.name} <span>{countTab(t.key)}</span>
            </button>
          ))}
        </div>
        <div className="people-tools">
          <input
            className="people-search"
            type="search"
            placeholder="Search by name or email"
            aria-label="Search team members"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="people-export" onClick={handleExport} disabled={visibleRows.length === 0}>
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>

      <div className="card people-card">
        <table className="people-table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Approved objectives</th>
              <th>Version</th>
              <th>Employee avg</th>
              <th>Your avg</th>
              <th>Evaluation</th>
              <th>Waiting for review</th>
              <th>History</th>
              <th aria-label="Open" />
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 && (
              <tr>
                <td colSpan={9} className="muted">{rows.length === 0 ? 'No team members.' : 'No matching employees.'}</td>
              </tr>
            )}
            {visibleRows.map((r) => (
              <tr
                key={r.member.id}
                className={r.waiting > 0 ? 'row-waiting' : ''}
                onClick={() => setOpenId(r.member.id)}
              >
                <td>
                  <div className="people-person">
                    <Avatar name={r.member.fullName} />
                    <div>
                      <strong>{r.member.fullName}</strong>
                      {r.member.email && <div className="muted people-email">{r.member.email}</div>}
                    </div>
                  </div>
                </td>
                <td>{r.own.length}</td>
                <td>{versionOf(r.own) ? <VersionTag version={versionOf(r.own)} /> : <span className="muted">-</span>}</td>
                <td>{r.selfAvg != null ? <span className="avg-chip" title={ratingLabel(r.selfAvg)}>{r.selfAvg.toFixed(1)}</span> : <span className="muted">-</span>}</td>
                <td>{r.managerAvg != null ? <span className="avg-chip strong" title={ratingLabel(r.managerAvg)}>{r.managerAvg.toFixed(1)}</span> : <span className="muted">-</span>}</td>
                <td>
                  {r.evalStatus
                    ? <span className={`badge ${r.evalStatus.cls}`}>{r.evalStatus.text}</span>
                    : <span className="muted" title={`Needs ${MIN_OBJECTIVES}+ approved objectives`}>Not ready</span>}
                  {r.evalStatus && <DeadlineBadges deadline={r.deadline} />}
                </td>
                <td>
                  {r.waiting > 0
                    ? <span className="pending-chip">{r.waiting} to review</span>
                    : <span className="muted">0</span>}
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <HistoryButton userId={r.member.id} employeeName={r.member.fullName} iconOnly />
                </td>
                <td className="row-open-cell">
                  {r.waiting > 0 ? <span className="row-review">Review</span> : null}
                  <ChevronRight size={18} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {opened && (
        <div className="people-popup-overlay" onClick={() => setOpenId(null)}>
          <div className="people-popup" onClick={(e) => e.stopPropagation()}>
            <button className="people-popup-close" type="button" onClick={() => setOpenId(null)}>
              ✕
            </button>
            <TeamMemberEvaluations employee={opened.member} objectives={opened.own} windows={deadlines?.windows} onChanged={loadAll} />
          </div>
        </div>
      )}
    </div>
  );
}

export default TeamEvaluationsPage;