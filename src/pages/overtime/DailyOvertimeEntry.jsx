import { useEffect, useRef, useState } from "react";
import { api } from "./OvertimeApi";
import { useAuth } from "../../context/AuthContext";
import * as Yup from "yup";
import { useForm, useWatch } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { styles } from "./OvertimeStyles";
import { readKept, writeKept } from "../../hooks/useKeptState.js";

// Compare Jordan wall times without applying the browser's time zone.
function calculateTotalMinutes(start, end) {
  if (!start || !end || end <= start) return 0;
  const difference = Date.parse(end + "Z") - Date.parse(start + "Z");
  return Number.isFinite(difference) ? difference / 60000 : 0;
}

const overtimeTimeFormatter = new Intl.DateTimeFormat("en", {
  timeZone: "Asia/Amman",
  calendar: "gregory",
  numberingSystem: "latn",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function validateOvertimeHasEnded(endDateTime) {
  if (!endDateTime) return true;

  const { year, month, day, hour, minute } = Object.fromEntries(
    overtimeTimeFormatter.formatToParts(new Date()).map(({ type, value }) => [type, value]),
  );
  const currentTime = `${year.padStart(4, "0")}-${month}-${day}T${hour}:${minute}`;
  return endDateTime <= currentTime;
}

const validationRules = {
  overtimeType: Yup.string()
    .required("Please select an overtime type.")
    .oneOf(["Normal", "Project"], "Invalid overtime type."),

  projectId: Yup.string().when("overtimeType", {
    is: "Project",
    then: (schema) =>
      schema
        .required("Please select a project.")
        .matches(/^[1-9]\d*$/, {
          message: "Please select a valid project.",
          excludeEmptyString: true,
        })
        .test(
          "project-id-range",
          "Please select a valid project.",
          (value) => !value || Number(value) <= 2147483647,
        ),
    otherwise: (schema) => schema.notRequired(),
  }),

  startDateTime: Yup.string().required("Please enter a start date and time."),
  endDateTime: Yup.string()
    .required("Please enter an end date and time.")
    .test(
      "valid-interval",
      "End date and time must be after the start.",
      (end, { parent }) => !end || !parent.startDateTime || end > parent.startDateTime,
    )
    .test(
      "overtime-has-ended",
      "You cannot submit an overtime request before the overtime period has ended.",
      validateOvertimeHasEnded,
    ),

  reason: Yup.string()
    .trim()
    .required("Please provide a reason for overtime.")
    .test(
      "reason-length",
      "The reason cannot exceed 500 characters.",
      (_value, { originalValue }) =>
        typeof originalValue !== "string" || originalValue.length <= 500,
    ),
};
const overtimeSchema = Yup.object(validationRules);

const missingPeriod = "No overtime period has been configured for your department for the selected date. Please contact HR.";

export default function DailyOvertimeEntry({ request, onCancel, onResubmitted }) {
  const { user, token } = useAuth();

  // Start with a fresh form when a different employee signs in.
  return (
    <OvertimeRequestForm
      key={`${user.id}-${request?.id ?? "new"}`}
      token={token}
      request={request}
      onCancel={onCancel}
      onResubmitted={onResubmitted}
    />
  );
}

function OvertimeRequestForm({ token, request, onCancel, onResubmitted }) {
  const editing = Boolean(request);
  const [employee, setEmployee] = useState(request ?? null);
  const [projects, setProjects] = useState(
    request?.projectId ? [{ id: request.projectId, name: request.projectName }] : [],
  );

  const {
    register,
    handleSubmit: handleFormSubmit,
    control,
    getValues,
    reset,
    setValue,
    clearErrors,
    trigger,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(overtimeSchema),

    // a new request starts from what the employee last typed here (kept between pages)
    defaultValues: editing ? {
      overtimeType: request.overtimeType ?? "",
      projectId: request.projectId?.toString() ?? "",
      startDateTime: request.startDateTime.slice(0, 16),
      endDateTime: request.endDateTime.slice(0, 16),
      reason: request.reason ?? "",
    } : readKept("overtime.newRequest", {
      overtimeType: "", projectId: "", startDateTime: "", endDateTime: "", reason: "",
    }),
  });

  const [overtimeType, projectId, startDateTime, endDateTime, reason] = useWatch({
    control,
    name: ["overtimeType", "projectId", "startDateTime", "endDateTime", "reason"],
  });
  useEffect(() => {
    if (!editing) writeKept("overtime.newRequest", { overtimeType, projectId, startDateTime, endDateTime, reason });
  }, [editing, overtimeType, projectId, startDateTime, endDateTime, reason]);
  const totalMinutes = calculateTotalMinutes(startDateTime, endDateTime);
  const isProject = overtimeType === "Project";

  const [error, setError] = useState("");
  const [projectError, setProjectError] = useState("");
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectRefresh, setProjectRefresh] = useState(0);
  const submissionDialog = useRef(null);
  const [submitting, setSubmitting] = useState(false);
  const [invalidPeriod, setInvalidPeriod] = useState(null);
  const periodBlocked = invalidPeriod !== null && invalidPeriod.start === startDateTime && invalidPeriod.end === endDateTime;
  const submissionInProgress = useRef(false);

  useEffect(() => {
    if (endDateTime) {
      void trigger("endDateTime");
    }
  }, [startDateTime, endDateTime, trigger]);

  useEffect(() => {
    if (editing) return;
    let ignoreResponse = false;

    // The authenticated endpoint returns both employee information fields.
    api("/employee")
      .then((data) => {
        if (!ignoreResponse) setEmployee(data);
      })
      .catch((error) => {
        if (!ignoreResponse) setError(error.message);
      });

    // Ignore requests from a previous session or an unmounted form.
    return () => {
      ignoreResponse = true;
    };
  }, [token, editing]);

  useEffect(() => {
    if (editing || !isProject) return;
    let controller;

    async function loadProjects() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      setProjectsLoading(true);
      try {
        const data = await api("/projects", "GET", undefined, signal);
        if (signal.aborted) return;
        const selected = getValues("projectId");
        if (selected && !data.some((project) => project.id === Number(selected))) {
          setValue("projectId", "");
        }
        setProjects(data);
        setProjectError("");
      } catch (error) {
        if (signal.aborted) return;
        setProjects([]);
        setValue("projectId", "");
        setProjectError(error.message);
      } finally {
        if (!signal.aborted) setProjectsLoading(false);
      }
    }

    // Assignments can change while the employee has the form open.
    loadProjects();
    window.addEventListener("focus", loadProjects);
    return () => {
      controller.abort();
      window.removeEventListener("focus", loadProjects);
    };
  }, [token, editing, isProject, getValues, setValue, projectRefresh]);

  function clearFeedback() {
    setError("");
  }

  // Reset editable fields and their validation errors.
  function handleClear() {
    reset({ overtimeType: "", projectId: "", startDateTime: "", endDateTime: "", reason: "" });
    clearFeedback();
  }

  async function onSubmit(data) {
    if (submissionInProgress.current || periodBlocked) return;

    clearFeedback();

    submissionInProgress.current = true;
    setSubmitting(true);

    const details = {
      startDateTime: data.startDateTime,
      endDateTime: data.endDateTime,
      reason: data.reason,
    };

    try {
      if (editing) {
        const result = await api(`/requests/${request.id}/resubmit`, "POST", details);
        onResubmitted(result.message);
        return;
      }

      await api("/requests", "POST", {
        ...details,
        overtimeType: data.overtimeType,
        projectId: data.overtimeType === "Project" ? Number(data.projectId) : null,
      });
      submissionDialog.current?.showModal();
      // a submitted request is no longer unsaved typing: the next visit starts with an empty form
      writeKept("overtime.newRequest", undefined);
    } catch (error) {
      // Only a real submission response can block this worked interval.
      if (error.message.startsWith("No overtime period has been configured for your department")) {
        setInvalidPeriod({ start: details.startDateTime, end: details.endDateTime });
      } else {
        setError(error.message);
      }
    } finally {
      submissionInProgress.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full">
      <div className="box-border rounded-(--radius) border border-(--border) bg-(--surface) p-6 ot-card [@media(max-width:768px)]:p-4">
        <h2 className="m-[0_0_8px]! text-[26px]! font-semibold text-(color:--text)">
          {editing ? "Edit Overtime Request" : "Overtime Request"}
        </h2>

        <p className="mb-6 text-(color:--text-muted)">
          {editing
            ? <>Manager’s return reason: {request.rejectionReason ?? "—"}</>
            : "Submit a request to record your overtime work."}
        </p>

        <dialog
          ref={submissionDialog}
          className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-(--radius) border border-(--border) bg-(--surface) p-6 text-(color:--text) backdrop:bg-[color-mix(in_srgb,var(--text)_40%,transparent)]"
          aria-labelledby="overtime-submit-title"
        >
          <h2 id="overtime-submit-title" className={styles.dialogHeading}>
            Overtime request submitted successfully
          </h2>
          <form method="dialog" className="mt-5 flex justify-end">
            <button type="submit" className={styles.dialogCancelButton}>OK</button>
          </form>
        </dialog>

        <form
          className="flex flex-col gap-6"
          onChange={clearFeedback}
          onSubmit={(event) => handleFormSubmit(onSubmit, clearFeedback)(event)}
        >
          <fieldset disabled={submitting} className="contents">
            {/* Employee Information */}
            <section className="flex flex-col gap-4">
              <h3 className={styles.sectionHeading}>Employee Information</h3>

              <div className={styles.formGrid}>
                {/* Employee Name */}
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="employeeName">
                    Employee Name
                  </label>

                  <input
                    className={styles.readOnlyControl}
                    id="employeeName"
                    type="text"
                    value={employee?.employeeName ?? ""}
                    readOnly
                  />
                </div>

                {/* Department */}
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="department">
                    Department
                  </label>

                  <input
                    className={styles.readOnlyControl}
                    id="department"
                    type="text"
                    value={employee?.departmentName ?? ""}
                    readOnly
                  />
                </div>
              </div>
            </section>

            {/* Overtime Details */}
            <section className="flex flex-col gap-4">
              <h3 className={styles.sectionHeading}>Overtime Details</h3>

              {/*overtime type*/}
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="overtimeType">
                  Overtime type
                </label>
                <select
                  id="overtimeType"
                  disabled={editing}
                  aria-invalid={Boolean(errors.overtimeType)}
                  aria-describedby={errors.overtimeType ? "overtimeType-error" : undefined}
                  className={`${styles.fieldControl} ${errors.overtimeType ? styles.invalidBorder : ""}`}
                  {...register("overtimeType", {
                    onChange: (e) => {
                      if (e.target.value !== "Project") {
                        setValue("projectId", "");
                        clearErrors("projectId");
                      }
                    },
                  })}
                >
                  <option value="" disabled hidden>Select Overtime Type</option>
                  <option value="Normal">Normal</option>
                  <option value="Project">Project</option>
                </select>
                {errors.overtimeType && (
                  <p id="overtimeType-error" className={styles.fieldError}>
                    {errors.overtimeType.message}
                  </p>
                )}
              </div>

              {editing && (
                <>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel} htmlFor="requestId">Request ID</label>
                    <input id="requestId" className={styles.readOnlyControl} value={request.id} readOnly />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel} htmlFor="compensationType">Compensation type</label>
                    <input
                      id="compensationType"
                      className={styles.readOnlyControl}
                      value={request.compensationType === "TimeOff" ? "Time Off" : request.compensationType ?? "—"}
                      readOnly
                    />
                  </div>
                </>
              )}

              {isProject && (
                <>
                  {/* Project Selection */}
                  <div className={styles.field}>
                    <label className={styles.fieldLabel} htmlFor="project">
                      Project *
                    </label>

                    <select
                      className={`${styles.fieldControl} cursor-pointer ${errors.projectId ? styles.invalidBorder : ""}`}
                      id="project"
                      aria-invalid={Boolean(errors.projectId)}
                      aria-describedby={errors.projectId ? "project-error" : undefined}
                      {...register("projectId")}
                      onFocus={() => setProjectRefresh((value) => value + 1)}
                      disabled={editing}
                    >
                      <option value="" disabled>
                        {projectsLoading
                          ? "Loading projects…"
                          : projectError
                            ? "Projects unavailable"
                            : projects.length
                              ? "Select Project"
                              : "No assigned projects"}
                      </option>

                      {projects.map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.name}
                        </option>
                      ))}
                    </select>
                    {errors.projectId && (
                      <p id="project-error" className={styles.fieldError}>{errors.projectId.message}</p>
                    )}
                    {projectError && <p role="alert">{projectError}</p>}
                  </div>
                </>
              )}

              {/* Date and Time Selection */}
              <div className={styles.formGrid}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="startDateTime">
                    Start Date and Time *
                  </label>

                  <input
                    className={`${styles.fieldControl} ${
                      errors.startDateTime ? styles.invalidBorder : ""
                    }`}
                    id="startDateTime"
                    aria-invalid={Boolean(errors.startDateTime)}
                    aria-describedby={errors.startDateTime ? "startDateTime-error" : undefined}
                    type="datetime-local"
                    required
                    {...register("startDateTime")}
                  />
                  {errors.startDateTime && (
                    <p id="startDateTime-error" className={styles.fieldError}>
                      {errors.startDateTime.message}
                    </p>
                  )}
                </div>

                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="endDateTime">
                    End Date and Time *
                  </label>

                  <input
                    className={`${styles.fieldControl} ${errors.endDateTime ? styles.invalidBorder : ""}`}
                    id="endDateTime"
                    aria-invalid={Boolean(errors.endDateTime)}
                    aria-describedby={errors.endDateTime ? "endDateTime-error" : undefined}
                    type="datetime-local"
                    required
                    {...register("endDateTime")}
                  />
                  {errors.endDateTime && (
                    <p id="endDateTime-error" className={styles.fieldError}>
                      {errors.endDateTime.message}
                    </p>
                  )}
                </div>
              </div>

              {/* Automatically Calculated Duration */}
              <div className="flex items-center justify-between gap-4 rounded-[8px] border border-(--border) bg-(--primary-soft) px-5 py-4">
                <span className="text-[15px] font-semibold text-(color:--primary)">
                  Total Overtime Duration
                </span>

                <strong className="text-[24px] font-semibold whitespace-nowrap text-(color:--primary) [@media(max-width:768px)]:text-[20px]">
                  {(totalMinutes / 60).toFixed(2)} h
                </strong>
              </div>

              {/* Reason for Overtime */}
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="overtimeReason">
                  Reason for Overtime *
                </label>

                <textarea
                  className={`${styles.fieldControl} ${errors.reason ? styles.invalidBorder : ""} min-h-[100px] resize-y placeholder:text-(color:--text-muted) `}
                  id="overtimeReason"
                  aria-invalid={Boolean(errors.reason)}
                  aria-describedby={errors.reason ? "overtimeReason-error" : undefined}
                  placeholder="Enter the reason for overtime..."
                  maxLength={500}
                  rows={4}
                  {...register("reason")}
                />

                {errors.reason && (
                  <p id="overtimeReason-error" className={styles.fieldError}>{errors.reason.message}</p>
                )}
                <small className="text-right text-[12px] text-(color:--text-muted)">
                  {reason.length} / 500
                </small>
              </div>
            </section>

            {/* API error */}
            {(periodBlocked || error) && (
              <p role="alert" className="text-[14px] text-(color:--danger)">
                {periodBlocked ? missingPeriod : error}
              </p>
            )}

            {/* Form Actions */}
            <div className="flex items-center justify-end gap-3 border-t border-(--border) pt-5 [@media(max-width:480px)]:flex-col">
              <button
                type="button"
                onClick={editing ? onCancel : handleClear}
                className={`${styles.actionButton} border border-(--border) bg-(--surface) text-(color:--text) [&:hover]:bg-(--bg)`}
              >
                {editing ? "Cancel" : "Clear"}
              </button>

              <button
                type="submit"
                disabled={submitting || periodBlocked}
                className={`${styles.actionButton} w-auto border-none bg-(--primary) text-white [&:hover]:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {editing ? "Resubmit Request" : "Submit Request"}
              </button>
            </div>
          </fieldset>
        </form>
      </div>
    </div>
  );
}
