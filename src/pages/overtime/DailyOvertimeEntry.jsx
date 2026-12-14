import { useEffect, useRef, useState } from "react";
import { api } from "./OvertimeApi";
import { useAuth } from "../../context/AuthContext";
import * as Yup from "yup";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { styles } from "./OvertimeStyles";

// Yup handles required fields separately from format checks.
function validateDate(value) {
  if (!value) {
    return true;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  if (isNaN(date.getTime())) {
    return false;
  }

  return date.toISOString().slice(0, 10) === value;
}
function validateDateRange(value, context) {
  const startDate = context.parent.startDate;

  if (!startDate || !value) {
    return true;
  }

  if (!validateDate(startDate) || !validateDate(value)) {
    return true;
  }

  return value >= startDate;
}
function validateTime(value) {
  if (!value) {
    return true;
  }

  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

  return timePattern.test(value);
}
function validateTimeRange(value, context) {
  const startTime = context.parent.startTime;

  if (!startTime || !value) {
    return true;
  }

  if (!validateTime(startTime) || !validateTime(value)) {
    return true;
  }

  return value > startTime;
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

function validateOvertimeHasEnded(endTime, { parent: { endDate } }) {
  if (!endDate || !endTime || !validateDate(endDate) || !validateTime(endTime)) {
    return true;
  }

  const { year, month, day, hour, minute } = Object.fromEntries(
    overtimeTimeFormatter.formatToParts(new Date()).map(({ type, value }) => [type, value]),
  );
  const currentTime = `${year.padStart(4, "0")}-${month}-${day}T${hour}:${minute}`;
  return `${endDate}T${endTime}` <= currentTime;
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

  startDate: Yup.string()
    .required("Please enter a start date.")
    .test("valid-start-date", "Please enter a valid start date.", validateDate),

  endDate: Yup.string()
    .required("Please enter an end date.")
    .test("valid-end-date", "Please enter a valid end date.", validateDate)
    .test(
      "valid-date-range",
      "End date cannot be before start date.",
      validateDateRange,
    ),
  startTime: Yup.string()
    .required("Please enter a start time.")
    .test("valid-start-time", "Please enter a valid start time.", validateTime),

  endTime: Yup.string()
    .required("Please enter an end time.")
    .test("valid-end-time", "Please enter a valid end time.", validateTime)
    .test(
      "valid-time-range",
      "End time must be after start time.",
      validateTimeRange,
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

export default function DailyOvertimeEntry() {
  const { user, token } = useAuth();

  // Start with a fresh form when a different employee signs in.
  return <OvertimeRequestForm key={user.id} token={token} />;
}

function OvertimeRequestForm({ token }) {
  const [employee, setEmployee] = useState(null);
  const [projects, setProjects] = useState([]);

  const {
    register,
    handleSubmit: handleFormSubmit,
    watch,
    reset,
    setValue,
    clearErrors,
    trigger,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(overtimeSchema),

    defaultValues: {
      overtimeType: "",
      projectId: "",
      startDate: "",
      endDate: "",
      startTime: "",
      endTime: "",
      reason: "",
    },
  });

  const [overtimeType, startDate, endDate, startTime, endTime, reason] = watch([
    "overtimeType",
    "startDate",
    "endDate",
    "startTime",
    "endTime",
    "reason",
  ]);
  const isProject = overtimeType === "Project";

  const [error, setError] = useState("");
  const [projectError, setProjectError] = useState("");
  const [projectsLoading, setProjectsLoading] = useState(true);
  const submissionDialog = useRef(null);
  const [submitting, setSubmitting] = useState(false);
  const submissionInProgress = useRef(false);

  useEffect(() => {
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
  }, [token]);
  useEffect(() => {
    let ignoreResponse = false;

    api("/projects")
      .then((data) => {
        if (ignoreResponse) return;
        setProjects(data);
        setProjectError("");
      })
      .catch((error) => {
        if (!ignoreResponse) setProjectError(error.message);
      })
      .finally(() => {
        if (!ignoreResponse) setProjectsLoading(false);
      });

    return () => {
      ignoreResponse = true;
    };
  }, [token]);

  function clearFeedback() {
    setError("");
  }

  // Reset editable fields and their validation errors.
  function handleClear() {
    reset();
    clearFeedback();
  }

  function calculateTotalMinutes(startDate, endDate, startTime, endTime) {
    // Incomplete or invalid inputs do not have a duration yet.
    if (
      !startDate || !endDate || !startTime || !endTime ||
      !validateDate(startDate) || !validateDate(endDate) ||
      !validateTime(startTime) || !validateTime(endTime)
    ) {
      return 0;
    }

    // Calculate the number of selected days.
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (end < start) {
      return 0;
    }

    const millisecondsPerDay = 24 * 60 * 60 * 1000;

    const difference = end - start;
    const numberOfDays = difference / millisecondsPerDay + 1;

    // Convert start time into minutes.
    const [startHours, startMinutes] = startTime.split(":").map(Number);

    // Convert end time into minutes.
    const [endHours, endMinutes] = endTime.split(":").map(Number);

    const dailyStart = startHours * 60 + startMinutes;
    const dailyEnd = endHours * 60 + endMinutes;

    // Calculate overtime duration per day.
    const dailyMinutes = dailyEnd - dailyStart;

    if (dailyMinutes <= 0) {
      return 0;
    }

    // Calculate total overtime across all selected days.
    return numberOfDays * dailyMinutes;
  }

  const totalMinutes = calculateTotalMinutes(
    startDate,
    endDate,
    startTime,
    endTime,
  );

  async function onSubmit(data) {
    if (submissionInProgress.current) return; //Prevents duplicate submissions

    clearFeedback();

    submissionInProgress.current = true;
    setSubmitting(true);

    const overtimeRequest = {
      overtimeType: data.overtimeType,

      projectId:
        data.overtimeType === "Project" ? Number(data.projectId) : null,

      startDate: data.startDate,
      endDate: data.endDate,
      startTime: `${data.startTime}:00`,
      endTime: `${data.endTime}:00`,
      reason: data.reason,
    };

    try {
      await api("/requests", "POST", overtimeRequest);

      submissionDialog.current?.showModal();
    } catch (error) {
      setError(error.message);
    } finally {
      submissionInProgress.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full">
      <div className="box-border rounded-(--radius) border border-(--border) bg-(--surface) p-6 [box-shadow:var(--shadow)] [@media(max-width:768px)]:p-4">
        <h2 className="m-[0_0_8px]! text-[26px]! font-semibold text-(color:--text)">
          Overtime Request
        </h2>

        <p className="mb-6 text-(color:--text-muted)">
          Submit a request to record your overtime work.
        </p>

        <dialog
          ref={submissionDialog}
          className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-(--radius) border border-(--border) bg-(--surface) p-6 text-(color:--text) backdrop:bg-black/40"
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
          onSubmit={handleFormSubmit(onSubmit, clearFeedback)}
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

              {/* Project Selection */}
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="project">
                  Project{isProject ? " *" : ""}
                </label>

                <select
                  className={`${styles.fieldControl} cursor-pointer ${errors.projectId ? styles.invalidBorder : ""}`}
                  id="project"
                  aria-invalid={Boolean(errors.projectId)}
                  aria-describedby={errors.projectId ? "project-error" : undefined}
                  {...register("projectId")}
                  disabled={!isProject}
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

              {/* Date and Time Selection */}
              <div className={styles.formGrid}>
                {/* Start Date */}
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="startDate">
                    Start Date *
                  </label>

                  <input
                    className={`${styles.fieldControl} ${
                      errors.startDate ? styles.invalidBorder : ""
                    }`}
                    id="startDate"
                    aria-invalid={Boolean(errors.startDate)}
                    aria-describedby={errors.startDate ? "startDate-error" : undefined}
                    type="date"
                    {...register("startDate")}
                  />
                  {errors.startDate && (
                    <p id="startDate-error" className={styles.fieldError}>
                      {errors.startDate.message}
                    </p>
                  )}
                </div>

                {/* End Date */}
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="endDate">
                    End Date *
                  </label>

                  <input
                    className={`${styles.fieldControl} ${errors.endDate ? styles.invalidBorder : ""}`}
                    id="endDate"
                    aria-invalid={Boolean(errors.endDate)}
                    aria-describedby={errors.endDate ? "endDate-error" : undefined}
                    type="date"
                    {...register("endDate", {
                      onChange: () => {
                        if (endTime) void trigger("endTime");
                      },
                    })}
                  />
                  {errors.endDate && (
                    <p id="endDate-error" className={styles.fieldError}>
                      {errors.endDate.message}
                    </p>
                  )}
                </div>

                {/* Start Time */}
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="startTime">
                    Start Time *
                  </label>
                  <input
                    className={`${styles.fieldControl} ${errors.startTime ? styles.invalidBorder : ""}`}
                    id="startTime"
                    aria-invalid={Boolean(errors.startTime)}
                    aria-describedby={errors.startTime ? "startTime-error" : undefined}
                    type="time"
                    {...register("startTime")}
                  />
                  {errors.startTime && (
                    <p id="startTime-error" className={styles.fieldError}>
                      {errors.startTime.message}
                    </p>
                  )}
                </div>

                {/* End Time */}
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor="endTime">
                    End Time *
                  </label>

                  <input
                    className={`${styles.fieldControl} ${errors.endTime ? styles.invalidBorder : ""}`}
                    id="endTime"
                    aria-invalid={Boolean(errors.endTime)}
                    aria-describedby={errors.endTime ? "endTime-error" : undefined}
                    type="time"
                    {...register("endTime", { onChange: () => trigger("endTime") })}
                  />
                  {errors.endTime && (
                    <p id="endTime-error" className={styles.fieldError}>
                      {errors.endTime.message}
                    </p>
                  )}
                </div>
              </div>

              {/* Automatically Calculated Duration */}
              <div className="flex items-center justify-between gap-4 rounded-[8px] border border-(--border) bg-(--primary-soft) px-5 py-4">
                <span className="text-[15px] font-medium text-(color:--primary)">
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
            {error && (
              <p role="alert" className="text-[14px] text-(color:--danger)">
                {error}
              </p>
            )}

            {/* Form Actions */}
            <div className="flex items-center justify-end gap-3 border-t border-(--border) pt-5 [@media(max-width:480px)]:flex-col">
              <button
                type="button"
                onClick={handleClear}
                className={`${styles.actionButton} border border-(--border) bg-(--surface) text-(color:--text) [&:hover]:bg-(--bg)`}
              >
                Clear
              </button>

              <button
                type="submit"
                disabled={submitting}
                className={`${styles.actionButton} w-auto border-none bg-(--primary) text-white [&:hover]:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50`}
              >
                Submit Request
              </button>
            </div>
          </fieldset>
        </form>
      </div>
    </div>
  );
}
