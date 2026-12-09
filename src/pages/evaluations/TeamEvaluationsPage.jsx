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
  { key: 'Re-evaluated', name: 'Re-evaluated', color: '#f59e0b' },
  { key: 'Accepted', name: 'Accepted', color: '#22c55e' },
];

// Combined evaluation status for one team member's approved objectives.
// Only meaningful once they have 3+ of them (same rule as the rest of the app).
function evaluationStatus(objectives) {
  if (objectives.length < MIN_OBJECTIVES) return null;

  const pending = objectives.filter((o) => o.selfRating != null && o.managerRating == null);
  const reviewed = objectives.filter((o) => o.managerRating != null);
  const notYetRatedByEmployee = objectives.filter((o) => o.selfRating == null).length;

  if (pending.length > 0) return { text: 'Pending review', cls: 'badge-info' };
  if (notYetRatedByEmployee === objectives.length) return { text: 'Waiting for employee', cls: 'badge-info' };
  if (reviewed.some((o) => o.managerAccepted === false)) return { text: 'Re-evaluated', cls: 'badge-warning' };
  return { text: 'Accepted', cls: 'badge-success' };
}

// Popup content: one employee's objectives. One combined status + one Accept all /
// Re-evaluate action for everything still waiting for review (not per objective).
// The cards reuse "card objective-form" / "slots-grid" from objectives.css so this
// popup has the exact same card look and spacing as the My Objectives page.
function TeamMemberEvaluations({ employee, objectives, onChanged }) {
  // hooks first, always — even for the "not enough objectives yet" early return below
  const [reEvaluating, setReEvaluating] = useState(false);
  const [picks, setPicks] = useState({}); // { [objectiveId]: number } manager's new rating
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

  const pending = objectives.filter((o) => o.selfRating != null && o.managerRating == null);
  const done = objectives.filter((o) => o.managerRating != null || o.selfRating == null);
  const reviewed = objectives.filter((o) => o.managerRating != null);
  const notYetRatedByEmployee = objectives.filter((o) => o.selfRating == null).length;

  // one combined status for the whole batch, since accepting/re-evaluating
  // happens for everything at once, not objective by objective
  let overallStatus = { text: 'No objectives', cls: 'badge-info' };
  if (objectives.length > 0) {
    if (pending.length > 0) {
      overallStatus = { text: `${pending.length} pending`, cls: 'badge-info' };
    } else if (notYetRatedByEmployee === objectives.length) {
      overallStatus = { text: 'Waiting for employee', cls: 'badge-info' };
    } else if (reviewed.some((o) => o.managerAccepted === false)) {
      overallStatus = { text: 'Re-evaluated', cls: 'badge-warning' };
    } else {
      overallStatus = { text: 'Accepted', cls: 'badge-success' };
    }
  }

  function pick(objectiveId, value) {
    setPicks((p) => ({ ...p, [objectiveId]: value }));
  }

  async function handleAcceptAll() {
    setSaving(true);
    setNote(null);
    try {
      await Promise.all(pending.map((o) => reviewObjectiveRating(o.id, null)));
      setNote({ text: 'Accepted.', isError: false });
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
    setSaving(true);
    setNote(null);
    try {
      await Promise.all(toSend.map((o) => reviewObjectiveRating(o.id, picks[o.id])));
      setPicks({});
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
        </div>
      </div>

      {objectives.length === 0 && <p className="muted">No approved objectives yet.</p>}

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
              <button className="btn-primary" type="button" disabled={saving} onClick={handleAcceptAll}>
                Accept all ({pending.length})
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
              <button className="btn-primary" type="button" disabled={saving} onClick={handleSendReEvaluation}>
                {saving ? 'Sending...' : 'Send'}
              </button>
              <button
                className="btn-secondary"
                type="button"
                onClick={() => {
                  setReEvaluating(false);
                  setPicks({});
                }}
              >
                Cancel
              </button>
            </>
          )}
          {note && <p className={`eval-note ${note.isError ? 'error-text' : 'ok'}`}>{note.text}</p>}
        </div>
      )}

      <div className="slots-grid">
        {done.map((o) => (
          <div className="card objective-form" key={o.id}>
            <h2>{o.title}</h2>
            {o.description && <p className="eval-desc">{o.description}</p>}
            <ObjectiveEvaluation objective={o} mode="manager" />
          </div>
        ))}
      </div>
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
        <h1>Team Evaluations</h1>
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
      waiting: own.filter((o) => o.selfRating != null && o.managerRating == null).length,
      evalStatus: evaluationStatus(own),
    };
  });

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
      <h1>Team Evaluations</h1>
      <p className="muted-text">Open an employee to review their objective ratings.</p>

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

      <div className="card people-card">
        <table className="people-table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Approved objectives</th>
              <th>Waiting for review</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="muted">No team members.</td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.member.id} onClick={() => setOpenId(r.member.id)}>
                <td><strong>{r.member.fullName}</strong></td>
                <td>{r.own.length}</td>
                <td>
                  {r.waiting > 0
                    ? <span className="status-chip status-PendingApproval">{r.waiting}</span>
                    : '0'}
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