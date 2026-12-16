import PageHeader from '../../components/PageHeader';
import { Link } from 'react-router-dom';
import { History } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getTeamMembers, reviewObjectiveRating } from '../../api/evaluationsApi';
import { getTeamObjectives } from '../../api/objectivesApi';
import RatingPicker from '../../components/RatingPicker';
import ObjectiveEvaluation from './ObjectiveEvaluation';
import './evaluations.css';
import '../people/people.css';
import '../objectives/objectives.css';


const MIN_OBJECTIVES = 3;

// evaluation categories for the chart — same colors used elsewhere in the app
const EVAL_STATUSES = [
  { key: 'Waiting for employee', name: 'Waiting for employee', color: '#94a3b8' },
  { key: 'Pending review', name: 'Pending review', color: '#3b82f6' },
  { key: 'Awaiting sign-off', name: 'Awaiting sign-off', color: '#a855f7' },
  { key: 'Re-evaluated', name: 'Re-evaluated', color: '#f59e0b' },
  { key: 'Approved', name: 'Approved', color: '#22c55e' },
];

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
          <h3>{employee.fullName}</h3>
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
          <h3>{employee.fullName}</h3>
          <span className={`badge ${overallStatus.cls}`}>{overallStatus.text}</span>
          <Link to={`/performance/history/${employee.id}`} state={{ employeeName: employee.fullName }} className="btn-secondary" style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <History size={16} /> View history
          </Link>
        </div>
      </div>

      {objectives.length === 0 && <p className="muted">No approved objectives yet.</p>}

      {batchReviewMessage && (
        <p className="eval-note eval-batch-comment">
          <strong>Employee asked for review:</strong> {batchReviewMessage}
        </p>
      )}

      <div className="slots-grid">
        {pending.map((o) => (
          <div className="card objective-form" key={o.id}>
            <h2>{o.title}</h2>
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
          </div>
        ))}
      </div>

      {pending.length > 0 && (
        <div className="eval-page-actions">
          {!reEvaluating && (
            <>
              <button className="btn-primary" type="button" disabled={saving} onClick={handleApproveAll}>
                Approve all ({pending.length})
              </button>
              <button
                className="btn-secondary"
                type="button"
                disabled={saving}
                onClick={() => setReEvaluating(true)}
              >
                Re-evaluate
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
            {awaitingEmployee.map((o) => (
              <div className="card objective-form" key={o.id}>
                <h2>{o.title}</h2>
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
            {resolved.map((o) => (
              <div className="card objective-form" key={o.id}>
                <h2>{o.title}</h2>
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
    };
  });

  const query = search.trim().toLowerCase();
  const visibleRows = query
    ? rows.filter((r) => `${r.member.fullName || ''} ${r.member.email || ''}`.toLowerCase().includes(query))
    : rows;
  const opened = rows.find((r) => r.member.id === openId);

  // chart data: one bar per team member who has 3+ approved objectives
  const evaluable = rows.filter((r) => r.evalStatus);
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

      <div className="dash-panel" style={{ marginBottom: 16 }}>
        <h3>Evaluation status per employee</h3>
        {evaluable.length === 0 ? (
          <p className="muted-text">No one has 3+ approved objectives to evaluate yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              {EVAL_STATUSES.map((s) => (
                <Bar key={s.key} dataKey={s.name} stackId="eval" fill={s.color} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="people-toolbar">

        <span />

        <input

          className="people-search"

          type="search"

          placeholder="Search by name or email"

          aria-label="Search team members"

          value={search}

          onChange={(e) => setSearch(e.target.value)}

        />

      </div>


      <div className="card people-card">
        <table className="people-table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Approved objectives</th>
              <th>Waiting for review</th>
              <th>History</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">{rows.length === 0 ? 'No team members.' : 'No matching employees.'}</td>
              </tr>
            )}
            {visibleRows.map((r) => (
              <tr key={r.member.id} onClick={() => setOpenId(r.member.id)}>
                <td><strong>{r.member.fullName}</strong></td>
                <td>{r.own.length}</td>
                <td>
                  {r.waiting > 0
                    ? <span className="status-chip status-PendingApproval">{r.waiting}</span>
                    : '0'}
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <Link to={`/performance/history/${r.member.id}`} state={{ employeeName: r.member.fullName }} className="btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <History size={16} /> View history
                  </Link>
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