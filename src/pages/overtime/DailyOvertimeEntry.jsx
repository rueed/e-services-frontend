import { useEffect, useRef, useState } from "react";
import { api } from "./OvertimeApi";
import { useAuth } from "../../context/AuthContext";
// Shared Tailwind styling
const field = "flex min-w-0 flex-col gap-2";

const fieldLabel = "text-[14px] font-medium text-(color:--text)";

// Shared styling for inputs, dropdowns and textareas.
const fieldControl =
  "box-border w-full rounded-(--radius-sm) border border-(--border) bg-(--surface) px-3 py-2.5 text-[15px] text-(color:--text) focus:border-(--primary) focus:[outline:none]! focus:[box-shadow:0_0_0_3px_var(--primary-soft)]";

const readOnlyControl = `${fieldControl} cursor-default read-only:bg-(--bg) read-only:text-(color:--text-muted)`;

const actionButton =
  "cursor-pointer rounded-(--radius-sm) px-6 py-2.5 text-[14px] font-medium [@media(max-width:480px)]:w-full";

const sectionHeading =
  "m-0! rounded-(--radius-sm) bg-(--primary-soft) px-4 py-3 text-[17px] font-semibold text-(color:--primary)!";

const formGrid = "grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4";

export default function DailyOvertimeEntry() {
  const { user, token } = useAuth();

  // Start with a fresh form when a different employee signs in.
  return <OvertimeRequestForm key={user.id} token={token} />;
}

function OvertimeRequestForm({ token }) {
  const [employee, setEmployee] = useState(null);

  // Stores all editable form values
  const [formData, setFormData] = useState({
    projectId: "",
    startDate: "",
    endDate: "",
    startTime: "",
    endTime: "",
    reason: "",
  });
  const [projects, setProjects] = useState([]);

  const [error, setError] = useState("");
  const [projectError, setProjectError] = useState("");
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [submitted, setSubmitted] = useState(false);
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

  function handleChange(e) {
    const { name, value } = e.target;

    setFormData((previousData) => ({
      ...previousData,
      [name]: value,
    }));//setFormData() updates the state and triggers a React re-render

    setError("");
    setSubmitted(false);
  }

  // Resets all form fields.
  function handleClear() {
    // setFormData({
    //   projectId: "",
    //   startDate: "",
    //   endDate: "",
    //   startTime: "",
    //   endTime: "",
    //   reason: "",
    // });

    setError("");
    setSubmitted(false);
  }

  function calculateTotalMinutes() {
    const { startDate, endDate, startTime, endTime } = formData;

    // Check if all fields are filled
    if (!startDate || !endDate || !startTime || !endTime) {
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

  const totalMinutes = calculateTotalMinutes();

  function validateDailyLimit() {
    const { startTime, endTime } = formData;

    const [startHours, startMinutes] = startTime.split(":").map(Number);
    const [endHours, endMinutes] = endTime.split(":").map(Number);

    const dailyStart = startHours * 60 + startMinutes;
    const dailyEnd = endHours * 60 + endMinutes;

    const dailyMinutes = dailyEnd - dailyStart;

    // return dailyMinutes > 0 && dailyMinutes <= 480;//8 hours
    return dailyMinutes>0;
  }
  function validateForm() {
    const { projectId, startDate, endDate, startTime, endTime, reason } =
      formData;

    if (!projectId) {
      return "Please select a project.";
    }

    if (!startDate || !endDate || !startTime || !endTime) {
      return "Please fill in all date and time fields.";
    }

    const start = new Date(`${startDate}T${startTime}`);
    const end = new Date(`${endDate}T${endTime}`);//combining the date and time

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return "Please enter valid dates and times.";
    }

    if (end <= start) {
      return "End date and time must be after start date and time.";
    }

    // Check the maximum daily overtime duration.
    if (endTime <= startTime) {
      return "End time must be after start time.";
    }

    if (!validateDailyLimit()) {
      return "Overtime cannot exceed 8 hours per day.";
    }

    if (!reason.trim()) {
      return "Please provide a reason for overtime.";
    }

    if (reason.length > 500) {
      return "The reason cannot exceed 500 characters.";
    }

    return "";
  }
  async function handleSubmit(e) {
    e.preventDefault();
    if (submissionInProgress.current) return;


    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    setError("");
    setSubmitted(false);
    submissionInProgress.current = true;
    setSubmitting(true);

    //this is the form of json that will be sent to the backend
    const overtimeRequest = {
      projectId: Number(formData.projectId),
      startDate: formData.startDate,
      endDate: formData.endDate,
      startTime: `${formData.startTime}:00`,
      endTime: `${formData.endTime}:00`,
      reason: formData.reason.trim(),
    };

    try {
      await api("/requests", "POST", overtimeRequest);
      handleClear();
      setSubmitted(true);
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

        {submitted && (
          <p className="ts-success" role="status">
            Overtime request submitted successfully.
          </p>
        )}

        <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
          <fieldset disabled={submitting} className="contents">
          {/* Employee Information */}
          <section className="flex flex-col gap-4">
            <h3 className={sectionHeading}>Employee Information</h3>

            <div className={formGrid}>
              {/* Employee Name */}
              <div className={field}>
                <label className={fieldLabel} htmlFor="employeeName">
                  Employee Name
                </label>

                <input
                  className={readOnlyControl}
                  id="employeeName"
                  type="text"
                  value={employee?.employeeName ?? ""}
                  readOnly
                />
              </div>

              {/* Department */}
              <div className={field}>
                <label className={fieldLabel} htmlFor="department">
                  Department
                </label>

                <input
                  className={readOnlyControl}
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
            <h3 className={sectionHeading}>Overtime Details</h3>

            {/* Project Selection */}
            <div className={field}>
              <label className={fieldLabel} htmlFor="project">
                Project *
              </label>

              <select
                className={`${fieldControl} cursor-pointer`}
                id="project"
                name="projectId"
                value={formData.projectId}
                onChange={handleChange}
              >
                <option value="" disabled>
                  {projectsLoading ? "Loading projects…" : projectError ? "Projects unavailable" : projects.length ? "Select Project" : "No assigned projects"}
                </option>

                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
              {projectError && <p role="alert">{projectError}</p>}
            </div>

            {/* Date and Time Selection */}
            <div className={formGrid}>
              {/* Start Date */}
              <div className={field}>
                <label className={fieldLabel} htmlFor="startDate">
                  Start Date *
                </label>

                <input
                  className={fieldControl}
                  id="startDate"
                  name="startDate"
                  type="date"
                  value={formData.startDate}
                  onChange={handleChange}
                />
              </div>

              {/* End Date */}
              <div className={field}>
                <label className={fieldLabel} htmlFor="endDate">
                  End Date *
                </label>

                <input
                  className={fieldControl}
                  id="endDate"
                  name="endDate"
                  type="date"
                  value={formData.endDate}
                  onChange={handleChange}
                />
              </div>

              {/* Start Time */}
              <div className={field}>
                <label className={fieldLabel} htmlFor="startTime">
                  Start Time *
                </label>

                <input
                  className={fieldControl}
                  id="startTime"
                  name="startTime"
                  type="time"
                  value={formData.startTime}
                  onChange={handleChange}
                />
              </div>

              {/* End Time */}
              <div className={field}>
                <label className={fieldLabel} htmlFor="endTime">
                  End Time *
                </label>

                <input
                  className={fieldControl}
                  id="endTime"
                  name="endTime"
                  type="time"
                  value={formData.endTime}
                  onChange={handleChange}
                />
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
            <div className={field}>
              <label className={fieldLabel} htmlFor="overtimeReason">
                Reason for Overtime *
              </label>

              <textarea
                className={`${fieldControl} min-h-[100px] resize-y placeholder:text-(color:--text-muted)`}
                id="overtimeReason"
                name="reason"
                value={formData.reason}
                onChange={handleChange}
                placeholder="Enter the reason for overtime..."
                maxLength={500}
                rows={4}
              />

              <small className="text-right text-[12px] text-(color:--text-muted)">
                {formData.reason.length} / 500
              </small>
            </div>
          </section>

          {/* Validation Error Message */}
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
              className={`${actionButton} border border-(--border) bg-(--surface) text-(color:--text) [&:hover]:bg-(--bg)`}
            >
              Clear
            </button>

            <button
              type="submit"
              disabled={submitting}
              className={`${actionButton} w-auto border-none bg-(--primary) text-white [&:hover]:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50`}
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
