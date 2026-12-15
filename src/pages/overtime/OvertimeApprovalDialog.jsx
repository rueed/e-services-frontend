import { useEffect, useRef } from "react";
import { styles } from "./OvertimeStyles";

export default function OvertimeApprovalDialog({
  decisions,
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
  for (const decision of decisions) {
    if (decision.action === "Paid") paid++;
    if (decision.action === "TimeOff") timeOff++;
    if (decision.action === "Reject") returned++;
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="overtime-confirm-title"
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-[480px] rounded-(--radius) border border-(--border) bg-(--surface) p-6 text-(color:--text) backdrop:bg-black/40 [box-shadow:var(--shadow)]"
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
          <span className={styles.mutedText}>Approved as Paid</span>
          <strong>{paid}</strong>
        </div>
        <div className={styles.dialogSummaryFirstRow + " pt-3"}>
          <span className={styles.mutedText}>Approved as Time Off</span>
          <strong>{timeOff}</strong>
        </div>
        <div className={styles.dialogSummaryFirstRow + " pt-3"}>
          <span className={styles.mutedText}>Returned for Correction</span>
          <strong>{returned}</strong>
        </div>
        <div className={styles.dialogSummaryLastRow}>
          <span className={styles.mutedText}>Total requests</span>
          <strong>{decisions.length}</strong>
        </div>
      </div>

      {error && <p role="alert" className={styles.fieldError}>{error}</p>}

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
          className="cursor-pointer rounded-(--radius-sm) bg-(--success) px-5 py-2.5 text-[14px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Submitting…" : "Confirm & Submit"}
        </button>
      </div>
    </dialog>
  );
}
