import { styles } from "./OvertimeStyles";

export default function OvertimeApprovalDialog({
  onClose,
  onConfirm,
  selectedCount,
  totalMinutes,
  compensationType,
}) {
  return (
    <div className={styles.dialogOverlay}>
      <div className="w-full max-w-[480px] rounded-(--radius) bg-(--surface) p-6 [box-shadow:var(--shadow)]">
        {/* Dialog Heading */}
        <div className={styles.dialogHeader}>
          <h2 className={styles.dialogHeading}>Confirm Approval</h2>

          <button
            type="button"
            onClick={onClose}
            className={styles.dialogCloseButton}
          >
            ×
          </button>
        </div>

        <p className={styles.dialogDescription}>
          Are you sure you want to approve the selected overtime requests?
        </p>

        {/* Approval Summary */}
        <div className="rounded-(--radius-sm) border border-(--border) bg-(--bg) p-4 mb-4">
          <div className={styles.dialogSummaryFirstRow}>
            <span className={styles.mutedText}>Selected requests</span>
            <strong>{selectedCount} requests</strong>{" "}
          </div>

          <div className="flex items-center justify-between border-b border-(--border) py-3">
            <span className={styles.mutedText}>Total overtime hours</span>
            <strong>{(totalMinutes / 60).toFixed(2)} hours</strong>{" "}
          </div>

          <div className={styles.dialogSummaryLastRow}>
            <span className={styles.mutedText}>Compensation type</span>
            <strong>
              {compensationType === "TimeOff" ? "Time Off" : compensationType}
            </strong>{" "}
          </div>
        </div>

        <p className="mb-5 text-[13px] text-(color:--text-muted)">
          The selected compensation type will apply to all selected requests.
        </p>
        {/* Action Buttons */}
        <div className={styles.dialogActions}>
          <button
            type="button"
            onClick={onClose}
            className={styles.dialogCancelButton}
          >
            Cancel
          </button>

          <button
            type="button"
            className="cursor-pointer rounded-(--radius-sm) bg-(--success) px-5 py-2.5 text-[14px] font-medium text-white"
            onClick={onConfirm}
          >
            Confirm Approval
          </button>
        </div>
      </div>
    </div>
  );
}
