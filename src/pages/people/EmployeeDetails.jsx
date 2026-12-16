import { History } from 'lucide-react';
import { useState } from 'react';
import { personStatus, personStatusName } from '../dashboard/dashboardData';
import ObjectiveEvaluation from '../evaluations/ObjectiveEvaluation';
import '../evaluations/evaluations.css';
import '../evaluations/evaluations.css';
import { Link } from 'react-router-dom';


const MIN_OBJECTIVES = 3;

// Combined evaluation status for one employee's objectives, same logic as
// the Team Evaluations page: only meaningful once they have 3+ approved objectives.
function evaluationStatus(objectives) {
  const approved = objectives.filter((o) => o.status === 'Approved');
  if (approved.length < MIN_OBJECTIVES) return null;

  const pending = approved.filter((o) => o.evaluationStatus === 'PendingManagerReview');
  const awaitingEmployee = approved.filter((o) => o.evaluationStatus === 'AwaitingEmployeeResponse');
  const resolved = approved.filter((o) => o.evaluationStatus === 'Resolved');
  const allNotRated = approved.every((o) => o.evaluationStatus === 'NotRated');

  if (pending.length > 0) return { text: 'Pending review', cls: 'badge-info' };
  if (allNotRated) return { text: 'Waiting for employee', cls: 'badge-info' };
  if (awaitingEmployee.length > 0) return { text: 'Awaiting sign-off', cls: 'badge-info' };
  if (resolved.some((o) => o.managerAccepted === false)) return { text: 'Re-evaluated', cls: 'badge-warning' };
  return { text: 'Approved', cls: 'badge-success' };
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

  // one shared manager comment / employee message for the whole approved batch —
  // a single re-evaluate / ask-for-review action applies to all of them together,
  // so show it once instead of repeating it under every objective
  const batchManagerComment = showEvaluation
    ? objectives.find((o) => o.status === 'Approved' && o.managerComment)?.managerComment
    : null;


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
          <span className={`status-chip status-${status}`} title="Objectives status">Objectives: {personStatusName(status)}</span>
          {evalStatus && <span className={`badge ${evalStatus.cls}`} title="Evaluation status">Evaluation: {evalStatus.text}</span>}
          <Link to={`/performance/history/${employee.id}`} state={{ employeeName: employee.fullName }} className="btn-secondary" style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <History size={16} />
          View history
          </Link>
        </div>
      </div>
      {batchManagerComment && (
        <p className="eval-note eval-batch-comment">
          <strong>Manager's comment:</strong> {batchManagerComment}
        </p>
      )}

      {rejectedWithReason && (
        <p className="error">Rejected: {rejectedWithReason.rejectionReason}</p>
      )}

      {objectives.length === 0 && <p className="muted">No objectives yet.</p>}

      {objectives.map((o) => (
        <div className="card objective-form" key={o.id}>
          <h2>{o.title}</h2>
          {o.description && <p className="eval-desc">{o.description}</p>}
          <p className="muted">
            {new Date(o.startDate).toLocaleDateString()} to {new Date(o.endDate).toLocaleDateString()}
          </p>

          {showEvaluation && o.status === 'Approved' && (
            <ObjectiveEvaluation objective={o} mode="manager" hideManagerComment />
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