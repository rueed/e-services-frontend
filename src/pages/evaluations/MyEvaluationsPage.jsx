import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getMyEvaluations } from '../../api/evaluationsApi';
import { getMyObjectives } from '../../api/objectivesApi';
import KpiCard from '../performance/KpiCard';
import './evaluations.css';

// the color of the score badge: green = great, yellow = ok, red = low
function scoreTone(score) {
  if (score >= 85) return 'good';
  if (score >= 70) return 'ok';
  return 'low';
}

// Employee view: my manager's evaluations about me (read only),
// and my feedback on each approved objective in one place.
// (To write or edit my own evaluation, open the objective card in Objectives.)
function MyEvaluationsPage() {
  const [evaluations, setEvaluations] = useState([]); // newest first
  const [objectives, setObjectives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // runs once, after the first render
  useEffect(() => {
    async function load() {
      try {
        const [evaluationsData, objectivesData] = await Promise.all([
          getMyEvaluations(),
          getMyObjectives(),
        ]);
        setEvaluations(evaluationsData);
        setObjectives(objectivesData);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="page">
        <h1>My Evaluations</h1>
        <p className="muted-text">Loading...</p>
      </div>
    );
  }

  // summary numbers
  const latest = evaluations.length > 0 ? evaluations[0].score : null;
  const previous = evaluations.length > 1 ? evaluations[1].score : null;
  const change = latest !== null && previous !== null ? latest - previous : null;
  const average =
    evaluations.length === 0
      ? '-'
      : (evaluations.reduce((sum, e) => sum + e.score, 0) / evaluations.length).toFixed(1);

  // approved objectives that have my evaluation or my manager's comment
  const feedback = objectives.filter(
    (o) => o.status === 'Approved' && (o.selfEvaluation || o.managerComment)
  );

  return (
    <div className="page">
      <h1>My Evaluations</h1>
      <p className="muted-text">
        Your manager's scores and comments, and the feedback on your objectives.
      </p>

      {error && <p className="error-text">{error}</p>}

      <div className="kpi-grid">
        <KpiCard label="Latest score" value={latest ?? '-'} icon="★" tone="primary" />
        <KpiCard label="Average score" value={average} icon="∑" tone="success" />
        <KpiCard label="Evaluations" value={evaluations.length} icon="≡" tone="neutral" />
        <KpiCard
          label="Change since last"
          value={change === null ? '-' : `${change > 0 ? '+' : ''}${change}`}
          icon={change !== null && change < 0 ? '↓' : '↑'}
          tone={change !== null && change < 0 ? 'danger' : 'success'}
        />
      </div>

      <div className="dash-panel my-eval-section">
        <h3>Manager evaluations</h3>
        {evaluations.length === 0 && (
          <p className="muted-text">Your manager has not evaluated you yet.</p>
        )}
        <div className="my-eval-list">
          {evaluations.map((e) => (
            <div key={e.id} className="my-eval-card">
              <div className="my-eval-head">
                <div>
                  <strong>{e.period}</strong>
                  {e.createdAt && (
                    <small>{new Date(e.createdAt).toLocaleDateString()}</small>
                  )}
                </div>
                <span className={`score-badge score-${scoreTone(e.score)}`}>{e.score} / 100</span>
              </div>
              {e.comment && <p className="eval-quote">{e.comment}</p>}
            </div>
          ))}
        </div>
      </div>

      <div className="dash-panel my-eval-section">
        <h3>Feedback on my objectives</h3>
        {feedback.length === 0 && (
          <p className="muted-text">
            Nothing here yet. Write your evaluation inside an approved objective.
          </p>
        )}
        <div className="my-eval-list">
          {feedback.map((o) => (
            <div key={o.id} className="my-eval-card">
              <div className="my-eval-head">
                <strong>{o.title}</strong>
                <Link to="/performance/objectives">Open →</Link>
              </div>
              {o.selfEvaluation && (
                <>
                  <small>My evaluation</small>
                  <p className="eval-quote">{o.selfEvaluation}</p>
                </>
              )}
              {o.managerComment ? (
                <>
                  <small>Manager comment</small>
                  <p className="eval-quote">{o.managerComment}</p>
                </>
              ) : (
                <small>Waiting for your manager's comment.</small>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default MyEvaluationsPage;