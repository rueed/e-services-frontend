import RatingPicker from '../../components/RatingPicker';
import { RatingDifference } from './EvaluationParts';
import { SelfMissedFlag } from './EvaluationDeadlines';
import './evaluations.css';

// Read-only display of an objective's rating status, driven by evaluationStatus
// (NotRated / PendingManagerReview / AwaitingEmployeeResponse / Resolved).
// mode "employee": shows my own rating, and the manager's rating once reviewed.
// mode "manager": shows the employee's rating, and my own rating once I've reviewed it.
// hideManagerComment: set true when the caller already shows the (shared, batch-level)
// comment once above a list of cards, so it isn't repeated on every card.
// hideManagerReply: the same for the manager's reply to a review request.
// No overall status pill here — the combined status is shown once, at the page/popup level.
export default function ObjectiveEvaluation({ objective, mode = 'employee', hideManagerComment = false, hideManagerReply = false }) {
  const isManager = mode === 'manager';
  const status = objective.evaluationStatus;

  return (
    <div className="eval-block">
      <div className="eval-block-head">
        <h4>Evaluation</h4>
      </div>

      {!isManager && objective.selfRating != null && (
        <div className="rating-row">
          <strong>Your rating</strong>
          <RatingPicker value={objective.selfRating} readOnly />
        </div>
      )}

      {objective.selfRatingMissed && (
        <SelfMissedFlag text={isManager ? undefined : 'You did not rate this objective before the self-assessment deadline, so your manager rated it alone.'} />
      )}

      {isManager && objective.selfRating == null && !objective.selfRatingMissed && (
        <p className="muted-text">The employee has not rated this objective yet.</p>
      )}

      {isManager && objective.selfRating != null && (
        <div className="rating-row">
          <strong>Employee rating</strong>
          <RatingPicker value={objective.selfRating} readOnly />
        </div>
      )}

      {objective.managerRating != null && (
        <div className="rating-row rating-final">
          <strong>
            {status === 'Resolved'
              ? `Final rating (${objective.selfRatingMissed ? 'rated by the manager alone' : objective.managerAccepted ? 'approved as-is' : 're-evaluated'})`
              : isManager
              ? 'Your rating'
              : "Manager's rating"}
          </strong>
          <RatingPicker value={objective.managerRating} readOnly />
        </div>
      )}

      {!isManager && <RatingDifference self={objective.selfRating} manager={objective.managerRating} />}

      {!hideManagerComment && objective.managerComment && (
        <p className="eval-note">
          <strong>Manager's comment:</strong> {objective.managerComment}
        </p>
      )}

      {objective.employeeReviewMessage && (
        <p className="eval-note">
          <strong>Employee asked for review:</strong> {objective.employeeReviewMessage}
        </p>
      )}

      {!hideManagerReply && objective.managerReply && (
        <p className="eval-note">
          <strong>{isManager ? 'Your reply' : "Manager's reply"}:</strong> {objective.managerReply}
        </p>
      )}

      {status === 'AwaitingEmployeeResponse' && (
        <p className="muted-text">Waiting on the employee to sign off or ask for review.</p>
      )}
      {status === 'PendingManagerReview' && objective.managerRating != null && (
        <p className="muted-text">Waiting on the manager to review again.</p>
      )}
    </div>
  );
}