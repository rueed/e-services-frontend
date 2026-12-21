import { styles } from "./OvertimeStyles";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as Yup from "yup";

const validationRule = {
  rejectionReason: Yup.string()
    .trim()
    .required("Please provide a reason.")
    .max(500, "The reason cannot exceed 500 characters."),
};

const rejectionSchema = Yup.object(validationRule);

export default function OvertimeRejection({
  onClose,
  onConfirm,
  selectedCount,
  totalMinutes,
  isReturn = false,
  returnToEmployee = false,
}) {
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(rejectionSchema),
    defaultValues: {
      rejectionReason: "",
    },
  });

  const rejectionReason = watch("rejectionReason");

  //This function will execute only when Yup validation passes.
  function onSubmit(data) {
    onConfirm(data.rejectionReason);
  }
  return (
    <div className={styles.dialogOverlay}>
      <form
        className="w-full max-w-[480px] max-h-[90vh] overflow-y-auto rounded-(--radius) bg-(--surface) p-6 [box-shadow:var(--shadow)]"
        onSubmit={handleSubmit(onSubmit)}
      >
        {/* Dialog Heading */}
        <div className={styles.dialogHeader}>
          <h2 className={styles.dialogHeading}>{isReturn ? "Prepare Return" : "Prepare Rejection"}</h2>

          <button
            type="button"
            onClick={onClose}
            className={styles.dialogCloseButton}
          >
            ×
          </button>
        </div>
        <p className={styles.dialogDescription}>
          {returnToEmployee
            ? "Explain what the employee needs to correct in the selected overtime requests."
            : isReturn
            ? "Explain why the Engineering Manager needs to review the selected overtime again."
            : "Enter a reason for rejecting these overtime requests."}
        </p>
        {/* Rejection Summary */}
        <div className={styles.rejectionSummary}>
          <div className={styles.dialogSummaryFirstRow}>
            <span className={styles.mutedText}>Selected requests</span>

            <strong>{selectedCount}</strong>
          </div>

          <div className={styles.dialogSummaryLastRow}>
            <span className={styles.mutedText}>Total overtime hours</span>

            <strong>{(totalMinutes / 60).toFixed(2)} hours</strong>
          </div>
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor="rejectionReason">
            {isReturn ? "Return Reason" : "Rejection Reason"} *
          </label>

          <textarea
            id="rejectionReason"
            className={`${styles.fieldControl} min-h-[100px] resize-y`}
            placeholder={isReturn ? "Enter the reason for return..." : "Enter the reason for rejection..."}
            maxLength={500}
            rows={4}
            {...register("rejectionReason")}
          />

          {errors.rejectionReason && (
            <p className={styles.fieldError}>
              {errors.rejectionReason.message}
            </p>
          )}

          <small className="text-right text-[12px] text-(color:--text-muted)">
            {rejectionReason.length} / 500
          </small>
        </div>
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
            type="submit"
            className="cursor-pointer rounded-(--radius-sm) bg-(--danger) px-5 py-2.5 text-[14px] font-medium text-white"
          >
            Save Decision
          </button>
        </div>
      </form>
    </div>
  );
}
