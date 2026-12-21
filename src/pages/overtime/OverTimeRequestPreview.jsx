import { useEffect, useState } from "react";
import { api } from "./OvertimeApi";
import OvertimeApprovalHistory from "./OvertimeApprovalHistory";
import { styles } from "./OvertimeStyles";

export default function OvertimeRequestPreview({ request, historyPath, onClose }) {
  const [history, setHistory] = useState({ events: [], loading: true, error: "" });

  useEffect(() => {
    if (!historyPath) return;
    const controller = new AbortController();
    api(historyPath, "GET", undefined, controller.signal)
      .then((events) => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(events)) throw new Error("Unexpected history response.");
        setHistory({ events, loading: false, error: "" });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setHistory({ events: [], loading: false, error: "Unable to load approval history. " + error.message });
        }
      });
    return () => controller.abort();
  }, [historyPath]);

  if (!request) return null;

  return (
    <div className={styles.dialogOverlay}>
      <div className="w-full max-w-[800px] max-h-[90vh] overflow-y-auto rounded-(--radius) bg-(--surface) p-6">

        {/* Modal Heading */}
        <div className="flex items-center justify-between mb-6">
          <h2 className={styles.dialogHeading}>
            Overtime Request Details #{request.id}
          </h2>

          <button
            type="button"
            onClick={onClose}
            className={styles.dialogCloseButton}
          >
            ×
          </button>
        </div>

        {/* Employee Information */}
        <section className={styles.previewSection}>
          <h3 className={styles.sectionHeading}>
            Employee Information
          </h3>

          <div className={styles.formGrid}>
            <div className={styles.field}>
              <label
                htmlFor="previewEmployeeName"
                className={styles.fieldLabel}
              >
                Employee Name
              </label>

              <input
                id="previewEmployeeName"
                type="text"
                value={request.employeeName}
                className={styles.previewReadOnlyControl}
                readOnly
              />
            </div>

            <div className={styles.field}>
              <label
                htmlFor="previewDepartment"
                className={styles.fieldLabel}
              >
                Department
              </label>

              <input
                id="previewDepartment"
                type="text"
                value={request.departmentName}
                className={styles.previewReadOnlyControl}
                readOnly
              />
            </div>
          </div>
        </section>

        {/* Overtime Details */}
        <section className={styles.previewSection}>
          <h3 className={styles.sectionHeading}>
            Overtime Details
          </h3>

          <div className={styles.formGrid}>

            {/* Overtime Type */}
            <div className={styles.field}>
              <label
                htmlFor="previewOvertimeType"
                className={styles.fieldLabel}
              >
                Overtime Type
              </label>

              <input
                id="previewOvertimeType"
                type="text"
                value={request.overtimeType}
                className={styles.previewReadOnlyControl}
                readOnly
              />
            </div>

            {/* Project */}
            <div className={styles.field}>
              <label
                htmlFor="previewProject"
                className={styles.fieldLabel}
              >
                Project
              </label>

              <input
                id="previewProject"
                type="text"
                value={request.projectName ?? "N/A"}
                className={styles.previewReadOnlyControl}
                readOnly
              />
            </div>

            <div className={styles.field}>
              <label
                htmlFor="previewStartDateTime"
                className={styles.fieldLabel}
              >
                Start Date and Time
              </label>

              <input
                id="previewStartDateTime"
                type="datetime-local"
                value={request.startDateTime.slice(0, 16)}
                className={styles.previewReadOnlyControl}
                readOnly
              />
            </div>

            <div className={styles.field}>
              <label
                htmlFor="previewEndDateTime"
                className={styles.fieldLabel}
              >
                End Date and Time
              </label>

              <input
                id="previewEndDateTime"
                type="datetime-local"
                value={request.endDateTime.slice(0, 16)}
                className={styles.previewReadOnlyControl}
                readOnly
              />
            </div>
          </div>
        </section>

        {/* Total Duration */}
        <div className="flex items-center justify-between rounded-(--radius-sm) bg-(--primary-soft) px-4 py-4 mb-6">
          <span className="font-semibold text-(color:--primary)">
            Total Overtime Duration
          </span>

          <span className="text-[24px] font-semibold text-(color:--primary)">
            {(request.totalMinutes / 60).toFixed(2)} hours
          </span>
        </div>

        {/* Reason for Overtime */}
        <div className={`${styles.field} mb-6`}>
          <label
            htmlFor="previewReason"
            className={styles.fieldLabel}
          >
            Reason for Overtime
          </label>

          <textarea
            id="previewReason"
            className={`${styles.previewReadOnlyControl} resize-none`}
            rows={4}
            value={request.reason}
            readOnly
          />
        </div>

        {request.rejectionReason &&
          (request.status === "ReturnedByProjectManager" || request.status === "ReturnedByManager") && (
          <div className={`${styles.field} mb-6`}>
            <strong className={styles.fieldLabel}>
              {request.status === "ReturnedByManager" ? "Manager’s return reason" : "Project Manager’s return reason"}
            </strong>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              {request.rejectionReason}
            </p>
          </div>
        )}

        <OvertimeApprovalHistory status={request.status} {...history} />

        {/* Close Button */}
        <div className="flex justify-end border-t border-(--border) pt-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-(--radius-sm) bg-(--primary) px-6 py-2.5 text-[14px] font-semibold text-white hover:bg-(--primary-hover)"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
