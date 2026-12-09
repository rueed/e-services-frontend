import RatingPicker from '../../components/RatingPicker';
import './evaluations.css';

// Read-only display of an objective's rating status.
// mode "employee": shows my own rating, and the manager's final rating if reviewed.
// mode "manager": shows the employee's rating, and the final rating if already reviewed.
// No status pill here anymore — the combined status is shown once, at the page/popup level.
export default function ObjectiveEvaluation({ objective, mode = 'employee' }) {
  const isManager = mode === 'manager';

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

      {isManager && objective.managerRating != null && (
        <div className="rating-row rating-final">
          <strong>Final rating ({objective.managerAccepted ? 'accepted as-is' : 're-evaluated'})</strong>
          <RatingPicker value={objective.managerRating} readOnly />
        </div>
      )}

      {isManager && objective.selfRating == null && (
        <p className="muted-text">The employee has not rated this objective yet.</p>
      )}

      {isManager && objective.selfRating != null && (
        <div className="rating-row">
          <strong>Employee rating</strong>
          <RatingPicker value={objective.selfRating} readOnly />
        </div>
      )}

      {!isManager && objective.managerRating != null && (
        <div className="rating-row rating-final">
          <strong>Manager's final rating</strong>
          <RatingPicker value={objective.managerRating} readOnly />
        </div>
      )}
    </div>
  );
}