import HistoryButton from './HistoryDrawer';
import PageHeader from '../../components/PageHeader';
import VersionChip from '../performance/VersionChip';
import { useEffect, useState } from 'react';
import {
  saveSelfEvaluation,
  signOffObjectiveRating,
  requestReviewObjectiveRating,
  getEvaluationWindows,
  getMyEvaluationObjectives,
} from '../../api/evaluationsApi';
import { EvaluationWindowsBanner, SelfMissedFlag } from './EvaluationDeadlines';
import { formatDate } from '../objectives/objectiveRules';
import RatingPicker from '../../components/RatingPicker';
import ObjectiveEvaluation from './ObjectiveEvaluation';
import { EvaluationSteps, RatingDifference, RatingGuide } from './EvaluationParts';
import { ratingLabel } from '../../components/ratingScale';
import { Send } from 'lucide-react';
import PageSkeleton from '../../components/feedback/Skeleton';
import { useToast } from '../../components/feedback/toastContext';
import './evaluations.css';
import '../objectives/objectives.css';
import { useKeptState } from '../../hooks/useKeptState.js';

const MIN_OBJECTIVES = 3;

// Employee page: pick a rating for each objective, then send them all with one button.
// Once the manager re-evaluates the batch, it comes back here for ONE combined
// Sign off / Ask for review response, the same way the whole batch moves together
// everywhere else in the app (rate together, approve together, re-evaluate together).
function MyEvaluationsPage() {
  const [objectives, setObjectives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deadlines, setDeadlines] = useState(null); // GET /evaluations/windows: { year, windows }

  const [picks, setPicks] = useKeptState('evaluations.mine.picks', {}); // { [objectiveId]: number } picked but not sent yet
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState(null); // { text, isError }

  const [asking, setAsking] = useKeptState('evaluations.mine.asking', false); // "Ask for review" message box open
  const [reviewMessage, setReviewMessage] = useKeptState('evaluations.mine.reviewMessage', '');
  const [responding, setResponding] = useState(false); // sign-off/ask-for-review in flight
  const toast = useToast();

  async function load() {
    try {
      const [data, windowsData] = await Promise.all([
        // the evaluation year's objectives (may be a year that already ended)
        getMyEvaluationObjectives(),
        // only the window banner and the rating lock depend on it
        getEvaluationWindows().catch(() => null),
      ]);
      setObjectives(data.filter((o) => o.status === 'Approved'));
      setDeadlines(windowsData);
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
        <PageSkeleton cards={0} panels={1} />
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

  // HR's self-assessment window (none set = rate any time, as before)
  const win = deadlines?.windows;
  const canRate = !win || win.selfOpen;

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
  // what the manager did last, so the employee knows what they are signing off on
  const batchManagerReply = awaitingMyResponse.find((o) => o.managerReply)?.managerReply;
  const managerDecision = batchManagerReply
    ? 'Your manager replied to your review request and kept the rating. Sign off to finish, or ask for another review.'
    : awaitingMyResponse.some((o) => o.selfRatingMissed)
    ? 'You did not rate these objectives before the self-assessment deadline, so your manager rated them alone. This rating is final: sign off to finish, or ask for another review.'
    : awaitingMyResponse.some((o) => o.managerAccepted === false)
    ? 'Your manager re-evaluated your ratings. This rating is final: sign off to finish, or ask for another review.'
    : 'Your manager approved your ratings as they are. Sign off to finish, or ask for another review.';

  // one combined status for everything together
  let overallStatus = { text: 'Needs rating', cls: 'badge-info' };
  if (notRated.length > 0 && win?.selfClosed) overallStatus = { text: 'Missed the deadline', cls: 'badge-danger' };
  else if (notRated.length > 0 && win?.selfNotOpenYet) overallStatus = { text: `Opens ${formatDate(win.selfStart)}`, cls: 'badge-info' };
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

  // which step of the evaluation we are on (4 = all done)
  let currentStep = 4;
  if (notRated.length > 0) currentStep = 0;
  else if (pendingManager.length > 0) currentStep = 1;
  else if (awaitingMyResponse.length > 0) currentStep = 2;

  const stats = [
    { label: 'Rated by you', value: `${objectives.length - notRated.length} of ${objectives.length}` },
    { label: 'Your average', value: selfAverage != null ? `${selfAverage} · ${ratingLabel(Number(selfAverage))}` : '-' },
    { label: "Manager's average", value: averageRating != null ? `${averageRating} · ${ratingLabel(Number(averageRating))}` : '-' },
  ];
  const pickedPercent = notRated.length === 0 ? 0 : Math.round((pickedCount / notRated.length) * 100);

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
      toast('Your ratings were sent to your manager.');
      toast('An email was sent to your manager.');
      await load();
    } catch (err) {
      setNote({ text: err.message, isError: true });
      // some ratings may have been saved: reload so a retry only sends the rest
      await load();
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
      toast('Signed off. Your evaluation is complete.');
      toast('An email was sent to your manager.');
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
      toast('Sent back to your manager for another look.');
      toast('An email was sent to your manager.');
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
        <VersionChip objectives={objectives} title="The set of objectives you are rating" />
        <HistoryButton style={{ marginLeft: 'auto' }} />
      </PageHeader>
      <EvaluationSteps current={currentStep} stats={stats} />
      <EvaluationWindowsBanner windows={win} year={deadlines?.year} />
      <RatingGuide key={notRated.length > 0 && canRate ? 'open' : 'closed'} defaultOpen={notRated.length > 0 && canRate} />
      {notRated.length > 0 && canRate && (
        <p className="muted-text">
          Pick a rating from 1 to 5 for each objective, then send them together.
          {win && ` You can send them until ${formatDate(win.selfEnd)}.`}
        </p>
      )}

      {error && <p className="error-text">{error}</p>}
      {note && <p className={`eval-note ${note.isError ? 'error-text' : 'ok'}`}>{note.text}</p>}

      {notRated.length > 0 && !canRate && (
        <>
          <h3>{win.selfClosed ? 'Not rated by you' : 'To rate'}</h3>
          {win.selfClosed ? (
            <SelfMissedFlag text={`You did not rate these objectives before the self-assessment deadline (${formatDate(win.selfEnd)}). Your manager will rate them.`} />
          ) : (
            <p className="muted-text">You can rate these objectives from {formatDate(win.selfStart)} to {formatDate(win.selfEnd)}.</p>
          )}
          <div className="slots-grid">
            {notRated.map((o, i) => (
              <div key={o.id} className="card objective-form">
                <div className="eval-card-head">
                  <span className="slot-number">{i + 1}</span>
                  <h2>{o.title}</h2>
                </div>
                {o.description && <p className="eval-desc">{o.description}</p>}
              </div>
            ))}
          </div>
        </>
      )}

      {notRated.length > 0 && canRate && (
        <>
          <h3>Needs your rating</h3>
          <div className="slots-grid">
            {notRated.map((o, i) => (
              <div key={o.id} className={`card objective-form eval-card-rate ${picks[o.id] ? 'is-picked' : ''}`}>
                <div className="eval-card-head">
                  <span className="slot-number">{i + 1}</span>
                  <h2>{o.title}</h2>
                </div>
                {o.description && <p className="eval-desc">{o.description}</p>}
                <div className="rating-row">
                  <strong>Your rating</strong>
                  <RatingPicker value={picks[o.id] || null} onChange={(v) => pick(o.id, v)} />
                </div>
              </div>
            ))}
          </div>

          <div className="card submit-bar eval-send-bar">
            <div className="eval-send-progress">
              <span><strong>{pickedCount}</strong> of {notRated.length} objectives rated</span>
              <div className="obj-time-bar"><span style={{ width: `${pickedPercent}%` }} /></div>
            </div>
            <button
              className="btn-primary"
              type="button"
              disabled={sending || pickedCount < notRated.length}
              onClick={handleSend}
              title={pickedCount < notRated.length ? 'Rate every objective first' : undefined}
            >
              <Send size={16} /> {sending ? 'Sending...' : 'Send ratings'}
            </button>
          </div>
        </>
      )}

      {awaitingMyResponse.length > 0 && (
        <>
          <h3>Waiting on your response</h3>
          <p className="muted-text">{managerDecision}</p>
          {batchManagerComment && (
            <p className="eval-note eval-batch-comment">
              <strong>Manager's comment:</strong> {batchManagerComment}
            </p>
          )}
          {batchManagerReply && (
            <p className="eval-note eval-batch-comment">
              <strong>Manager's reply:</strong> {batchManagerReply}
            </p>
          )}
          <div className="slots-grid">
            {awaitingMyResponse.map((o, i) => (
              <div key={o.id} className="card objective-form">
                <div className="eval-card-head">
                  <span className="slot-number">{i + 1}</span>
                  <h2>{o.title}</h2>
                </div>
                {o.description && <p className="eval-desc">{o.description}</p>}
                {o.selfRatingMissed ? (
                  <SelfMissedFlag text="You did not rate this objective before the deadline." />
                ) : (
                  <div className="rating-row">
                    <strong>Your rating</strong>
                    <RatingPicker value={o.selfRating} readOnly />
                  </div>
                )}
                <div className="rating-row">
                  <strong>Manager's rating</strong>
                  <RatingPicker value={o.managerRating} readOnly />
                </div>
                <RatingDifference self={o.selfRating} manager={o.managerRating} />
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
                  Sign off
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
            {[...pendingManager, ...resolved].map((o, i) => (
              <div key={o.id} className="card objective-form">
                <div className="eval-card-head">
                  <span className="slot-number">{i + 1}</span>
                  <h2>{o.title}</h2>
                </div>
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