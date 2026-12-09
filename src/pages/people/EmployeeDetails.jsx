import { useState } from 'react';
import { personStatus, personStatusName } from '../dashboard/dashboardData';
import RatingPicker from '../../components/RatingPicker';
import '../evaluations/evaluations.css';

const MIN_OBJECTIVES = 3;

function evaluationStatus(objectives) {
  const approved = objectives.filter((o) => o.status === 'Approved');
  if (approved.length < MIN_OBJECTIVES) return null;

  const pending = approved.filter((o) => o.selfRating != null && o.managerRating == null);
  const reviewed = approved.filter((o) => o.managerRating != null);
  const notYetRatedByEmployee = approved.filter((o) => o.selfRating == null).length;

  if (notYetRatedByEmployee === approved.length) return { text: 'Waiting for employee', cls: 'badge-info' };
  if (pending.length > 0) return { text: 'Pending review', cls: 'badge-info' };
  if (reviewed.some((o) => o.managerAccepted === false)) return { text: 'Re-evaluated', cls: 'badge-warning' };
  return { text: 'Accepted', cls: 'badge-success' };
}

// The details of one employee, shown under their row when the row is clicked.
// The status is shown once, next to the name.
// For a manager (canReview) it has Approve all / Reject all:
// the objectives of an employee are decided together, with one reason.
// For the admin view (showEvaluation) it also shows the combined evaluation
// status and each approved objective's self/manager rating, read-only.
function EmployeeDetails({ employee, objectives, canReview, showEvaluation, onApprove, onReject }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const status = personStatus(objectives);
  const pendingCount = objectives.filter((o) => o.status === 'PendingApproval').length;
  const rejectedWithReason = objectives.find(
    (o) => o.status === 'Rejected' && o.rejectionReason
  );
  const evalStatus = showEvaluation ? evaluationStatus(objectives) : null;

  async function handleApprove() {
    setError('');
    try {
      await onApprove(employee.id);
    } catch (err) {
      setError(err.message || 'Could not approve.');
    }
  }

  async function handleReject() {
    if (!reason.trim()) {
      setError('Please write the reason for rejecting.');
      return;
    }
    setError('');
    try {
      await onReject(employee.id, reason.trim());
      setRejecting(false);
      setReason('');
    } catch (err) {
      setError(err.message || 'Could not reject.');
    }
  }

  return (
    <div className="employee-details">
      <div className="popup-head">
        <div className="title-row">
          <h3>{employee.fullName}</h3>
          <span className={`status-chip status-${status}`}>{personStatusName(status)}</span>
          {evalStatus && <span className={`badge ${evalStatus.cls}`}>{evalStatus.text}</span>}
        </div>
      </div>

      {rejectedWithReason && (
        <p className="error">Rejected: {rejectedWithReason.rejectionReason}</p>
      )}

      {objectives.length === 0 && <p className="muted">No objectives yet.</p>}

      {objectives.map((o) => (
        <div className="popup-objective" key={o.id}>
          <strong>{o.title}</strong>
          {o.description && <p className="muted">{o.description}</p>}
          <p className="muted">
            {new Date(o.startDate).toLocaleDateString()} to {new Date(o.endDate).toLocaleDateString()}
          </p>

          {showEvaluation && o.status === 'Approved' && o.selfRating != null && (
            <div className="rating-row">
              <strong>Employee rating</strong>
              <RatingPicker value={o.selfRating} readOnly />
            </div>
          )}
          {showEvaluation && o.status === 'Approved' && o.managerRating != null && (
            <div className="rating-row rating-final">
              <strong>Final rating ({o.managerAccepted ? 'accepted as-is' : 're-evaluated'})</strong>
              <RatingPicker value={o.managerRating} readOnly />
            </div>
          )}
        </div>
      ))}

      {canReview && pendingCount > 0 && (
        <div className="popup-review">
          <div className="popup-actions">
            {rejecting ? (
              <>
                <input
                  placeholder="Reason for rejecting all"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <button type="button" className="btn-danger" onClick={handleReject}>
                  Confirm reject
                </button>
                <button type="button" className="btn-link" onClick={() => setRejecting(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn-approve" onClick={handleApprove}>
                  Approve all ({pendingCount})
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => {
                    setRejecting(true);
                    setReason('');
                    setError('');
                  }}
                >
                  Reject all
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {error && <p className="error">{error}</p>}
    </div>
  );
}

export default EmployeeDetails;