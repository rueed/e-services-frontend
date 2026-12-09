import { useEffect, useState } from 'react';
import { getMyObjectives } from '../../api/objectivesApi';
import { saveSelfEvaluation } from '../../api/evaluationsApi';
import RatingPicker from '../../components/RatingPicker';
import ObjectiveEvaluation from './ObjectiveEvaluation';
import './evaluations.css';
import '../objectives/objectives.css';

// Employee page: pick a rating for each objective, then send them all with one button.
// The cards reuse "card objective-form" / "slots-grid" from objectives.css so this page
// has the exact same card look and spacing as the My Objectives page.
function MyEvaluationsPage() {
  const [objectives, setObjectives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [picks, setPicks] = useState({}); // { [objectiveId]: number } picked but not sent yet
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState(null); // { text, isError }

  async function load() {
    try {
      const data = await getMyObjectives();
      setObjectives(data.filter((o) => o.status === 'Approved'));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // runs once, after the first render
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  if (loading) {
    return (
      <div className="objectives-page">
        <h1>Rate your objectives</h1>
        <p className="muted-text">Loading...</p>
      </div>
    );
  }

  const MIN_OBJECTIVES = 3;
  if (objectives.length < MIN_OBJECTIVES) {
    return (
      <div className="objectives-page">
        <h1>Rate your objectives</h1>
        <p className="muted-text">
          You need at least {MIN_OBJECTIVES} approved objectives before you can rate them.
        </p>
      </div>
    );
  }

  const notRated = objectives.filter((o) => o.selfRating == null);
  const rated = objectives.filter((o) => o.selfRating != null);
  const reviewed = rated.filter((o) => o.managerRating != null);
  const pickedCount = notRated.filter((o) => picks[o.id] != null).length;

  // one combined status for everything together, since the manager
  // accepts/re-evaluates the whole batch at once, not objective by objective
  let overallStatus = { text: 'Needs rating', cls: 'badge-info' };
  if (objectives.length > 0 && notRated.length === 0) {
    if (reviewed.length < rated.length) {
      overallStatus = { text: 'Waiting for manager', cls: 'badge-info' };
    } else if (reviewed.some((o) => o.managerAccepted === false)) {
      overallStatus = { text: 'Re-evaluated', cls: 'badge-warning' };
    } else {
      overallStatus = { text: 'Accepted', cls: 'badge-success' };
    }
  }

  function pick(objectiveId, value) {
    setPicks((p) => ({ ...p, [objectiveId]: value }));
  }

  // sends every picked rating together, in one go
  async function handleSend() {
    if (pickedCount < notRated.length) {
      setNote({ text: 'Rate every objective before sending.', isError: true });
      return;
    }

    setSending(true);
    setNote(null);
    try {
      await Promise.all(notRated.map((o) => saveSelfEvaluation(o.id, picks[o.id])));
      setPicks({});
      setNote({ text: 'Saved.', isError: false });
      await load();
    } catch (err) {
      setNote({ text: err.message, isError: true });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="objectives-page">
      <div className="title-row">
        <h1>Rate your objectives</h1>
        <span className={`badge ${overallStatus.cls}`}>{overallStatus.text}</span>
      </div>
      <p className="muted-text">
        Pick a rating from 1 to 5 for each objective, then send them all together.
      </p>

      {error && <p className="error-text">{error}</p>}

      <h3>Needs your rating ({notRated.length})</h3>
      {notRated.length === 0 && <p className="muted-text">Nothing to rate right now.</p>}
      <div className="slots-grid">
        {notRated.map((o) => (
          <div key={o.id} className="card objective-form">
            <h2>{o.title}</h2>
            {o.description && <p className="eval-desc">{o.description}</p>}
            <div className="rating-row">
              <strong>Your rating</strong>
              <RatingPicker value={picks[o.id] || null} onChange={(v) => pick(o.id, v)} />
            </div>
          </div>
        ))}
      </div>

      {notRated.length > 0 && (
        <div className="eval-page-actions">
          <button
            className="btn-primary"
            type="button"
            disabled={sending}
            onClick={handleSend}
          >
            {sending ? 'Sending...' : `Send ratings${pickedCount > 0 ? ` (${pickedCount})` : ''}`}
          </button>
          {note && <p className={`eval-note ${note.isError ? 'error-text' : 'ok'}`}>{note.text}</p>}
        </div>
      )}

      {rated.length > 0 && (
        <>
          <h3>Already rated ({rated.length})</h3>
          <div className="slots-grid">
            {rated.map((o) => (
              <div key={o.id} className="card objective-form">
                <h2>{o.title}</h2>
                {o.description && <p className="eval-desc">{o.description}</p>}
                <ObjectiveEvaluation objective={o} mode="employee" />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default MyEvaluationsPage;