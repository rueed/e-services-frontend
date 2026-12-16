import HistoryButton from './HistoryDrawer';
import PageHeader from '../../components/PageHeader';
import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getTeamMembers, reviewObjectiveRating } from '../../api/evaluationsApi';
import { getTeamObjectives } from '../../api/objectivesApi';
import RatingPicker from '../../components/RatingPicker';
import ObjectiveEvaluation from './ObjectiveEvaluation';
import './evaluations.css';
import { EVAL_STATUSES, axisProps, barProps, gridProps, legendProps, tooltipProps } from '../dashboard/chartTheme';
import '../people/people.css';
import '../objectives/objectives.css';
import KpiCard from '../performance/KpiCard';
import { Avatar } from '../dashboard/DashParts';
import { ratingLabel } from '../../components/ratingScale';
import { Users, PenLine, Hourglass, CheckCircle2, Star, BellRing, ChevronRight, Check, RefreshCw, Download } from 'lucide-react';
import { downloadCsv } from '../../utils/exportCsv';


const MIN_OBJECTIVES = 3;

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

// Combined evaluation status for one team member's approved objectives.
// Only meaningful once they have 3+ of them (same rule as the rest of the app).
// Driven by each objective's evaluationStatus (NotRated / PendingManagerReview /
// AwaitingEmployeeResponse / Resolved) rather than inferring it from rating nulls.
function evaluationStatus(objectives) {
  if (objectives.length < MIN_OBJECTIVES) return null;

  const pending = objectives.filter((o) => o.evaluationStatus === 'PendingManagerReview');
  const awaitingEmployee = objectives.filter((o) => o.evaluationStatus === 'AwaitingEmployeeResponse');
  const resolved = objectives.filter((o) => o.evaluationStatus === 'Resolved');
  const allNotRated = objectives.every((o) => o.evaluationStatus === 'NotRated');

  if (pending.length > 0) return { text: 'Pending review', cls: 'badge-info' };
  if (allNotRated) return { text: 'Waiting for employee', cls: 'badge-info' };
  if (awaitingEmployee.length > 0) return { text: 'Awaiting sign-off', cls: 'badge-info' };
  if (resolved.some((o) => o.managerAccepted === false)) return { text: 'Re-evaluated', cls: 'badge-warning' };
  return { text: 'Approved', cls: 'badge-success' };
}

// Popup content: one employee's objectives.
// - "pending": self-rated, waiting on the manager's review (first round, or after the
//   employee asked for another look) — manager can Approve all, or Re-evaluate the whole
//   batch at once with ONE shared comment (the same "treat it as one batch" rule used
//   everywhere else: rate together, send together, approve together).
// - "awaitingEmployee": manager already re-evaluated, waiting on the employee's sign-off
//   or review request — read-only for the manager.
// - "resolved": done (approved, or employee signed off).
function TeamMemberEvaluations({ employee, objectives, onChanged }) {
  // hooks first, always — even for the "not enough objectives yet" early return below
  const [reEvaluating, setReEvaluating] = useState(false);
  const [picks, setPicks] = useState({}); // { [objectiveId]: number } manager's new rating
  const [reEvalComment, setReEvalComment] = useState(''); // one shared comment for the whole batch
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState(null);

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
  const resolved = objectives.filter((o) => o.evaluationStatus === 'Resolved' || o.evaluationStatus === 'NotRated');

  const overallStatus = evaluationStatus(objectives) || { text: 'No objectives', cls: 'badge-info' };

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

  function pick(objectiveId, value) {
    setPicks((p) => ({ ...p, [objectiveId]: value }));
  }

  async function handleApproveAll() {
    setSaving(true);
    setNote(null);
    try {
      await Promise.all(pending.map((o) => reviewObjectiveRating(o.id, null)));
      setNote({ text: 'Approved.', isError: false });
      await onChanged();
    } catch (err) {
      setNote({ text: err.message, isError: true });
    } finally {
      setSaving(false);
    }
  }

  async function handleSendReEvaluation() {
    const toSend = pending.filter((o) => picks[o.id] != null);
    if (toSend.length === 0) {
      setNote({ text: 'Pick a rating for at least one objective.', isError: true });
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
      await Promise.all(toSend.map((o) => reviewObjectiveRating(o.id, picks[o.id], comment)));
      setPicks({});
      setReEvalComment('');
      setReEvaluating(false);
      setNote({ text: 'Re-evaluated.', isError: false });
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
          <small>{pending.length > 0 ? `${pending.length} waiting for you` : 'nothing waiting'}</small>
        </div>
      </div>

      {objectives.length === 0 && <p className="muted">No approved objectives yet.</p>}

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
              {reEvaluating
                ? `Pick a new rating for the objectives you disagree with (${changedCount} changed so far), then explain why.`
                : 'Approve the employee\'s ratings as they are, or re-evaluate them. It applies to all of them together.'}
            </span>
          </p>
        <div className="eval-page-actions">
          {!reEvaluating && (
            <>
              <button className="btn-primary" type="button" disabled={saving} onClick={handleApproveAll}>
                <Check size={16} /> Approve all as-is ({pending.length})
              </button>
              <button
                className="btn-secondary"
                type="button"
                disabled={saving}
                onClick={() => setReEvaluating(true)}
              >
                <RefreshCw size={15} /> Re-evaluate
              </button>
            </>
          )}
          {reEvaluating && (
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
          <div className="slots-grid">
            {awaitingEmployee.map((o, i) => (
              <div className="card objective-form popup-obj" key={o.id}>
                <div className="eval-card-head">
                  <span className="slot-number">{i + 1}</span>
                  <h2>{o.title}</h2>
                </div>
                {o.description && <p className="eval-desc">{o.description}</p>}
                <ObjectiveEvaluation objective={o} mode="manager" hideManagerComment />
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
          <div className="slots-grid">
            {resolved.map((o, i) => (
              <div className="card objective-form popup-obj" key={o.id}>
                <div className="eval-card-head">
                  <span className="slot-number">{i + 1}</span>
                  <h2>{o.title}</h2>
                </div>
                {o.description && <p className="eval-desc">{o.description}</p>}
                <ObjectiveEvaluation objective={o} mode="manager" hideManagerComment />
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
  const [search, setSearch] = useState(''); // filters the table by name or email
  const [tab, setTab] = useState('All');

  // freeze the page behind the popup so it can't be scrolled while it's open
  useEffect(() => {
    document.body.style.overflow = openId != null ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [openId]);

  async function loadAll() {
    try {
      const [membersData, objectivesData] = await Promise.all([
        getTeamMembers(),
        getTeamObjectives(),
      ]);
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
        <p className="muted-text">Loading...</p>
      </div>
    );
  }

  // one row per team member
  const rows = members.map((m) => {
    const own = objectives.filter((o) => o.userId === m.id);
    return {
      member: m,
      own,
      waiting: own.filter((o) => o.evaluationStatus === 'PendingManagerReview').length,
      evalStatus: evaluationStatus(own),
      selfAvg: average(own.map((o) => o.selfRating)),
      managerAvg: average(own.map((o) => o.managerRating)),
    };
  });

  const countTab = (key) => (key === 'All' ? rows.length : rows.filter((r) => tabOf(r) === key).length);
  const query = search.trim().toLowerCase();
  const visibleRows = rows
    .filter((r) => tab === 'All' || tabOf(r) === tab)
    .filter((r) => !query || `${r.member.fullName || ''} ${r.member.email || ''}`.toLowerCase().includes(query))
    // the people waiting for my review first
    .sort((a, b) => (b.waiting > 0) - (a.waiting > 0));

  function handleExport() {
    const fmt = (v) => (v != null ? v.toFixed(1) : '');
    downloadCsv(
      'team-evaluations',
      ['Employee', 'Email', 'Approved objectives', 'Employee avg', 'Your avg', 'Evaluation', 'Waiting for review'],
      visibleRows.map((r) => [
        r.member.fullName, r.member.email, r.own.length, fmt(r.selfAvg), fmt(r.managerAvg),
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
                <td colSpan={8} className="muted">{rows.length === 0 ? 'No team members.' : 'No matching employees.'}</td>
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
                <td>{r.selfAvg != null ? <span className="avg-chip" title={ratingLabel(r.selfAvg)}>{r.selfAvg.toFixed(1)}</span> : <span className="muted">-</span>}</td>
                <td>{r.managerAvg != null ? <span className="avg-chip strong" title={ratingLabel(r.managerAvg)}>{r.managerAvg.toFixed(1)}</span> : <span className="muted">-</span>}</td>
                <td>
                  {r.evalStatus
                    ? <span className={`badge ${r.evalStatus.cls}`}>{r.evalStatus.text}</span>
                    : <span className="muted" title={`Needs ${MIN_OBJECTIVES}+ approved objectives`}>Not ready</span>}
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
            <TeamMemberEvaluations employee={opened.member} objectives={opened.own} onChanged={loadAll} />
          </div>
        </div>
      )}
    </div>
  );
}

export default TeamEvaluationsPage;