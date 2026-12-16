import PageHeader from '../../components/PageHeader';
import { useEffect, useState } from 'react';
import { getMyObjectives } from '../../api/objectivesApi';
import {
  saveSelfEvaluation,
  signOffObjectiveRating,
  requestReviewObjectiveRating,
} from '../../api/evaluationsApi';
import RatingPicker from '../../components/RatingPicker';
import ObjectiveEvaluation from './ObjectiveEvaluation';
import './evaluations.css';
import '../objectives/objectives.css';
import { Link } from 'react-router-dom';
import { History } from 'lucide-react';

const MIN_OBJECTIVES = 3;

// Employee page: pick a rating for each objective, then send them all with one button.
// Once the manager re-evaluates the batch, it comes back here for ONE combined
// Sign off / Ask for review response, the same way the whole batch moves together
// everywhere else in the app (rate together, approve together, re-evaluate together).
function MyEvaluationsPage() {
  const [objectives, setObjectives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [picks, setPicks] = useState({}); // { [objectiveId]: number } picked but not sent yet
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState(null); // { text, isError }

  const [asking, setAsking] = useState(false); // "Ask for review" message box open
  const [reviewMessage, setReviewMessage] = useState('');
  const [responding, setResponding] = useState(false); // sign-off/ask-for-review in flight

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
        <PageHeader section="Performance" title="Rate your objectives" />
        <p className="muted-text">Loading...</p>
      </div>
    );
  }

  if (objectives.length < MIN_OBJECTIVES) {
    return (
      <div className="objectives-page">
        <PageHeader section="Performance" title="Rate your objectives" />
        <p className="muted-text">
          You need at least {MIN_OBJECTIVES} approved objectives before you can rate them.
        </p>
      </div>
    );
  }

  const notRated = objectives.filter((o) => o.evaluationStatus === 'NotRated');
  const pendingManager = objectives.filter((o) => o.evaluationStatus === 'PendingManagerReview');
  const awaitingMyResponse = objectives.filter((o) => o.evaluationStatus === 'AwaitingEmployeeResponse');
  const resolved = objectives.filter((o) => o.evaluationStatus === 'Resolved');
  const pickedCount = notRated.filter((o) => picks[o.id] != null).length;

   const ratedByManager = objectives.filter((o) => o.managerRating != null);
  const averageRating =
    ratedByManager.length > 0
      ? (ratedByManager.reduce((sum, o) => sum + o.managerRating, 0) / ratedByManager.length).toFixed(1)
      : null;

  // your own self-ratings' average — shows as soon as you send your evaluation,
  // not only once the manager approves or re-evaluates
  const selfRatedObjectives = objectives.filter((o) => o.selfRating != null);
  const selfAverage =
    selfRatedObjectives.length > 0
      ? (selfRatedObjectives.reduce((sum, o) => sum + o.selfRating, 0) / selfRatedObjectives.length).toFixed(1)
      : null;

  // one shared manager comment for the whole "awaiting your response" batch
  // (a single Re-evaluate action applies the same comment to every objective in it)
  const batchManagerComment = awaitingMyResponse.find((o) => o.managerComment)?.managerComment;

  // one combined status for everything together
  let overallStatus = { text: 'Needs rating', cls: 'badge-info' };
  if (notRated.length === 0) {
    if (awaitingMyResponse.length > 0) {
      overallStatus = { text: 'Awaiting your response', cls: 'badge-info' };
    } else if (pendingManager.length > 0) {
      overallStatus = { text: 'Waiting for manager', cls: 'badge-info' };
    } else if (resolved.some((o) => o.managerAccepted === false)) {
      overallStatus = { text: 'Re-evaluated', cls: 'badge-warning' };
    } else {
      overallStatus = { text: 'Approved', cls: 'badge-success' };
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

  // Sign off on the whole batch of re-evaluated objectives at once.
  async function handleSignOffAll() {
    setResponding(true);
    setNote(null);
    try {
      await Promise.all(awaitingMyResponse.map((o) => signOffObjectiveRating(o.id)));
      setNote({ text: 'Signed off.', isError: false });
      await load();
    } catch (err) {
      setNote({ text: err.message, isError: true });
    } finally {
      setResponding(false);
    }
  }

  // Ask for another look at the whole batch, with one shared message.
  async function handleRequestReviewAll() {
    const message = reviewMessage.trim();
    if (!message) {
      setNote({ text: 'Write a message explaining what you\'d like reviewed.', isError: true });
      return;
    }
    setResponding(true);
    setNote(null);
    try {
      await Promise.all(awaitingMyResponse.map((o) => requestReviewObjectiveRating(o.id, message)));
      setReviewMessage('');
      setAsking(false);
      setNote({ text: 'Sent back to your manager.', isError: false });
      await load();
    } catch (err) {
      setNote({ text: err.message, isError: true });
    } finally {
      setResponding(false);
    }
  }

  return (
    <div className="objectives-page">
       <PageHeader section="Performance" title="Rate your objectives">
        <span className={`badge ${overallStatus.cls}`}>{overallStatus.text}</span>
        {selfAverage != null && (
          <span className="badge badge-info">Your avg: {selfAverage}</span>
        )}
        {averageRating != null && (
          <span className="badge badge-info">Manager avg: {averageRating}</span>
        )}
        <Link to="/performance/history" className="btn-secondary" style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
  <History size={16} /> View history
</Link>
      </PageHeader>
      {notRated.length > 0 && (
        <p className="muted-text">Pick a rating from 1 to 5 for each objective, then send them all together.</p>
      )}

      {error && <p className="error-text">{error}</p>}
      {note && <p className={`eval-note ${note.isError ? 'error-text' : 'ok'}`}>{note.text}</p>}

      {notRated.length > 0 && (
        <>
          <h3>Needs your rating ({notRated.length})</h3>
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

          <div className="eval-page-actions">
            <button
              className="btn-primary"
              type="button"
              disabled={sending}
              onClick={handleSend}
            >
              {sending ? 'Sending...' : `Send ratings${pickedCount > 0 ? ` (${pickedCount})` : ''}`}
            </button>
          </div>
        </>
      )}

      {awaitingMyResponse.length > 0 && (
        <>
          <h3>Waiting on your response ({awaitingMyResponse.length})</h3>
          {batchManagerComment && (
            <p className="eval-note eval-batch-comment">
              <strong>Manager's comment:</strong> {batchManagerComment}
            </p>
          )}
          <div className="slots-grid">
            {awaitingMyResponse.map((o) => (
              <div key={o.id} className="card objective-form">
                <h2>{o.title}</h2>
                {o.description && <p className="eval-desc">{o.description}</p>}
                <div className="rating-row">
                  <strong>Your rating</strong>
                  <RatingPicker value={o.selfRating} readOnly />
                </div>
                <div className="rating-row">
                  <strong>Manager's rating</strong>
                  <RatingPicker value={o.managerRating} readOnly />
                </div>
              </div>
            ))}
          </div>

          <div className="eval-page-actions">
            {!asking ? (
              <>
                <button
                  className="btn-primary"
                  type="button"
                  disabled={responding}
                  onClick={handleSignOffAll}
                >
                  Sign off all ({awaitingMyResponse.length})
                </button>
                <button
                  className="btn-secondary"
                  type="button"
                  disabled={responding}
                  onClick={() => setAsking(true)}
                >
                  Ask for review
                </button>
              </>
            ) : (
              <>
                <textarea
                  className="eval-comment-input"
                  placeholder="What would you like reviewed? (required)"
                  value={reviewMessage}
                  onChange={(e) => setReviewMessage(e.target.value)}
                />
                <button
                  className="btn-primary"
                  type="button"
                  disabled={responding}
                  onClick={handleRequestReviewAll}
                >
                  {responding ? 'Sending...' : 'Send'}
                </button>
                <button
                  className="btn-secondary"
                  type="button"
                  onClick={() => {
                    setAsking(false);
                    setReviewMessage('');
                  }}
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        </>
      )}

      {(pendingManager.length > 0 || resolved.length > 0) && (
        <>
          <h3>Already rated ({pendingManager.length + resolved.length})</h3>
          <div className="slots-grid">
            {[...pendingManager, ...resolved].map((o) => (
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