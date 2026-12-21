import { styles } from "./OvertimeStyles";

const workflowStages = {
  Submitted: "Waiting for Engineering Manager approval",
  ApprovedByManager: "Waiting for Project Manager approval",
  ReturnedByProjectManager: "Returned to Engineering Manager for review",
  ReturnedByManager: "Returned to employee for correction",
  Approved: "Approved",
  Rejected: "Rejected",
};

const positionLabels = {
  Employee: "Employee",
  Manager: "Engineering Manager",
  ProjectManager: "Project Manager",
};

const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Asia/Amman",
});

function formatCompensation(value) {
  if (value === "TimeOff") return "Time Off";

  return value ?? "None";
}

function getCompensationText(event) {
  const previous = formatCompensation(event.previousCompensationType);
  const current = formatCompensation(event.compensationType);

  if (event.previousCompensationType !== event.compensationType) {
    return `${previous} → ${current}`;
  }

  return current;
}

export default function OvertimeApprovalHistory({
  status,
  events,
  loading,
  error,
}) {
  const isFinalStatus = status === "Approved" || status === "Rejected";

  const emptyMessage = isFinalStatus
    ? "Approval history is unavailable. This request is read-only."
    : "No approval history has been recorded.";

  return (
    <section className={styles.previewSection}>

      <div className="rounded-(--radius-sm) border border-(--border) bg-(--bg) px-4 py-3">
        <div className={styles.mutedText}>
          Current workflow stage
        </div>

        <strong>{workflowStages[status] ?? status}</strong>
      </div>

      <details open>
        <summary className={`${styles.sectionHeading} cursor-pointer`}>
          Approval History
        </summary>

        {loading && <p role="status">Loading approval history…</p>}

        {error && (
          <p role="alert" className={styles.fieldError}>
            {error}
          </p>
        )}

        {!loading && !error && events.length === 0 && (
          <p className={styles.mutedText}>{emptyMessage}</p>
        )}

        <ol className="m-0 list-none px-4 pt-4">
          {events.map((event) => {
            const hasCompensation =
              event.previousCompensationType || event.compensationType;

            const position =
              positionLabels[event.actorPosition] ?? event.actorPosition;

            const returnReasonLabel =
              event.actorPosition === "ProjectManager"
                ? "Project Manager’s return reason"
                : "Return reason";

            return (
              <li
                key={event.id}
                className="relative border-l-2 border-(--border) pb-5 pl-5 text-[14px] last:border-transparent last:pb-0"
              >
                <span
                  aria-hidden="true"
                  className="absolute top-1 -left-[7px] size-3 rounded-full bg-(--primary)"
                />

                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <strong>{event.action}</strong>

                  <time
                    dateTime={event.actionAtUtc}
                    className={styles.mutedText}
                  >
                    {dateTimeFormatter.format(new Date(event.actionAtUtc))} (Amman)
                  </time>
                </div>

                <div>
                  {event.actorName} · {position}
                </div>

                {hasCompensation && (
                  <div className="mt-1">
                    Compensation: {getCompensationText(event)}
                  </div>
                )}

                {event.returnReason && (
                  <div className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
                    <strong>{returnReasonLabel}: </strong>
                    {event.returnReason}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </details>
    </section>
  );
}