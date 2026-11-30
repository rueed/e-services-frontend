import { useEffect, useState } from 'react';
import { getTeamMembers, getTeamEvaluations, createEvaluation } from '../../api/evaluationsApi';
import { getTeamObjectives } from '../../api/objectivesApi';
import KpiCard from '../performance/KpiCard';
import EvaluationsList from './EvaluationsList';
import ObjectiveEvaluation from './ObjectiveEvaluation';
import './evaluations.css';

// the color of the score badge: green = great, yellow = ok, red = low
function scoreTone(score) {
  if (score >= 85) return 'good';
  if (score >= 70) return 'ok';
  return 'low';
}

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'waiting', label: 'Waiting for me' },
  { key: 'done', label: 'Up to date' },
];

// The form that writes a period evaluation (period + score + comment) for ONE employee.
// It keeps its own text in its own state, so each employee has their own form.
function EvaluationForm({ userId, onSaved }) {
  const [period, setPeriod] = useState('');
  const [score, setScore] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault(); // stop the browser from reloading the page
    setError('');

    if (!period.trim() || score === '') {
      setError('Please fill the period and the score.');
      return;
    }

    const numericScore = Number(score);
    if (numericScore < 0 || numericScore > 100) {
      setError('Score must be between 0 and 100.');
      return;
    }

    setSaving(true);
    try {
      await createEvaluation({
        userId,
        period: period.trim(),
        score: numericScore,
        comment: comment.trim(),
      });
      setPeriod('');
      setScore('');
      setComment('');
      await onSaved(); // reload the page data
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card evaluation-form" onSubmit={handleSubmit}>
      <h3>New evaluation</h3>
      {error && <p className="error-text">{error}</p>}

      <div className="field">
        <label htmlFor={`eval-period-${userId}`}>Period</label>
        <input
          id={`eval-period-${userId}`}
          className="input"
          placeholder="2026 Q4"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor={`eval-score-${userId}`}>Score (0 to 100)</label>
        <input
          id={`eval-score-${userId}`}
          className="input"
          type="number"
          min="0"
          max="100"
          step="0.5"
          value={score}
          onChange={(e) => setScore(e.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor={`eval-comment-${userId}`}>Comment</label>
        <textarea
          id={`eval-comment-${userId}`}
          className="input"
          rows={3}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </div>

      <button className="btn" type="submit" disabled={saving}>
        {saving ? 'Saving...' : 'Save evaluation'}
      </button>
    </form>
  );
}

// Manager view: who needs my comment? Open an employee to see their objectives,
// write a period evaluation and read the ones I wrote before.
function TeamEvaluationsPage() {
  const [members, setMembers] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [objectives, setObjectives] = useState([]); // approved objectives of my team
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [tab, setTab] = useState('all');
  const [openId, setOpenId] = useState(null); // the employee whose panel is open

  async function loadAll() {
    try {
      const [membersData, evaluationsData, objectivesData] = await Promise.all([
        getTeamMembers(),
        getTeamEvaluations(),
        getTeamObjectives(),
      ]);
      setMembers(membersData);
      setEvaluations(evaluationsData);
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
    <div className="page team-eval-page">        <h1>Team Evaluations</h1>
        <p className="muted-text">Loading...</p>
      </div>
    );
  }

  // { 3: "Employee Name" } so the history list can show names instead of ids
  const employeeNames = members.reduce((map, m) => {
    map[m.id] = m.fullName;
    return map;
  }, {});

  // one row per team member
  const rows = members.map((m) => {
    const own = objectives.filter((o) => o.userId === m.id);
    const written = evaluations
      .filter((e) => e.userId === m.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)); // newest first
    return {
      member: m,
      own,
      written,
      // the employee wrote an evaluation and I did not comment yet
      waiting: own.filter((o) => o.selfEvaluation && !o.managerComment).length,
      latest: written.length > 0 ? written[0].score : null,
    };
  });

  const waitingTotal = rows.reduce((sum, r) => sum + r.waiting, 0);
  const commentedTotal = objectives.filter((o) => o.managerComment).length;

  // tab counts and the rows we show
  const counts = {
    all: rows.length,
    waiting: rows.filter((r) => r.waiting > 0).length,
    done: rows.filter((r) => r.waiting === 0).length,
  };
  const shown = rows.filter((r) => {
    if (tab === 'waiting') return r.waiting > 0;
    if (tab === 'done') return r.waiting === 0;
    return true;
  });

  return (
    <div className="page team-eval-page">      <h1>Team Evaluations</h1>
      <p className="muted-text">
        Open an employee to comment on their objectives and write their period evaluation.
      </p>

      {error && <p className="error-text">{error}</p>}

      <div className="kpi-grid">
        <KpiCard label="Team members" value={rows.length} icon="☰" tone="primary" />
        <KpiCard label="Waiting for my comment" value={waitingTotal} icon="…" tone="warning" />
        <KpiCard label="Comments I wrote" value={commentedTotal} icon="✎" tone="success" />
        <KpiCard label="Evaluations I wrote" value={evaluations.length} icon="★" tone="primary" />
      </div>

      <div className="people-tabs">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={tab === t.key ? 'people-tab active' : 'people-tab'}
            onClick={() => setTab(t.key)}
          >
            {t.label} ({counts[t.key]})
          </button>
        ))}
      </div>

      {shown.length === 0 && <p className="muted-text">Nobody here.</p>}

      {shown.map((r) => {
        const open = openId === r.member.id;
        return (
          <div key={r.member.id} className="team-eval-item">
            <button
              type="button"
              className="team-eval-head"
              onClick={() => setOpenId(open ? null : r.member.id)}
            >
              <span className="team-eval-name">
                {r.member.fullName}
                <small>{r.own.length} approved objective(s)</small>
              </span>

              <span className="team-eval-chips">
                {r.waiting > 0 && (
                  <span className="status-PendingApproval">{r.waiting} waiting for comment</span>
                )}
                {r.latest !== null && (
                  <span className={`score-badge score-${scoreTone(r.latest)}`}>
                    Latest {r.latest}
                  </span>
                )}
                <span className="people-arrow">{open ? '▲' : '▼'}</span>
              </span>
            </button>

            {open && (
              <div className="team-eval-body">
                <h3 className="eval-member">Objectives</h3>
                {r.own.length === 0 && (
                  <p className="muted-text">No approved objectives yet.</p>
                )}
                <div className="eval-grid">
                  {r.own.map((o) => (
                    <div key={o.id} className="card eval-card">
                      <h3>{o.title}</h3>
                      {o.description && <p className="eval-desc">{o.description}</p>}
                      <p className="eval-desc">
                        {new Date(o.startDate).toLocaleDateString()} to{' '}
                        {new Date(o.endDate).toLocaleDateString()}
                      </p>
                      <ObjectiveEvaluation objective={o} mode="manager" />
                    </div>
                  ))}
                </div>

                <EvaluationForm userId={r.member.id} onSaved={loadAll} />

                <h3 className="eval-member">Evaluations I wrote</h3>
                <EvaluationsList evaluations={r.written} employeeNames={employeeNames} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default TeamEvaluationsPage;