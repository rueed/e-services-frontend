import { useEffect, useRef } from "react";
import { styles } from "./OvertimeStyles";
import { formatApprovalError } from "./formatApprovalError";

export default function OvertimeApprovalDialog({
  decisions,
  projectReview = false,
  busy,
  error,
  onClose,
  onConfirm,
}) {
  const dialog = useRef(null);
  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);

  let paid = 0;
  let timeOff = 0;
  let returned = 0;
  let approved = 0;
  for (const decision of decisions) {
    if (decision.action === "Paid") paid++;
    if (decision.action === "TimeOff") timeOff++;
    if (decision.action === "Approve") approved++;
    if (decision.action === "Reject" || decision.action === "Return") returned++;
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="overtime-confirm-title"
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-[480px] rounded-(--radius) border border-(--border) bg-(--surface) p-6 text-(color:--text) backdrop:bg-[color-mix(in_srgb,var(--text)_40%,transparent)] ot-card"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className={styles.dialogHeader}>
        <h2 id="overtime-confirm-title" className={styles.dialogHeading}>
          Confirm Overtime Decisions
        </h2>
      </div>

      <div className={styles.rejectionSummary}>
        <div className={styles.dialogSummaryFirstRow}>
          <span className={styles.mutedText}>{projectReview ? "Approvals" : "Approved as Paid"}</span>
          <strong>{projectReview ? approved : paid}</strong>
        </div>
        {!projectReview && (
          <div className={styles.dialogSummaryFirstRow + " pt-3"}>
            <span className={styles.mutedText}>Approved as Time Off</span>
            <strong>{timeOff}</strong>
          </div>
        )}
        <div className={styles.dialogSummaryFirstRow + " pt-3"}>
          <span className={styles.mutedText}>{projectReview ? "Returns" : "Returned for Correction"}</span>
          <strong>{returned}</strong>
        </div>
        <div className={styles.dialogSummaryLastRow}>
          <span className={styles.mutedText}>{projectReview ? "Total selected decisions" : "Total requests"}</span>
          <strong>{decisions.length}</strong>
        </div>
      </div>

      {error && <p role="alert" className={styles.fieldError}>{formatApprovalError(error)}</p>}

      <div className={styles.dialogActions}>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className={styles.dialogCancelButton}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="cursor-pointer rounded-(--radius-sm) bg-(--success) px-5 py-2.5 text-[14px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Submitting…" : "Confirm & Submit"}
        </button>
      </div>
    </dialog>
  );
}
