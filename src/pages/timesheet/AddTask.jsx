import PageHeader from '../../components/PageHeader';
import { useEffect, useState } from "react";
import DateFields from "./DateFields";
import { api } from "./timesheetApi";
import { addDays, dateKey, dateRangeError, shortDate } from "./helpers";
import { useKeptState } from "../../hooks/useKeptState.js";

export default function AddTask() {
  const today = dateKey(new Date());

  const [name, setName] = useKeptState('timesheet.addTask.name', "");
  const [description, setDescription] = useKeptState('timesheet.addTask.description', "");
  const [startDate, setStartDate] = useKeptState('timesheet.addTask.startDate', "");
  const [endDate, setEndDate] = useKeptState('timesheet.addTask.endDate', "");

  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useKeptState('timesheet.addTask.selectedProject', "");

  const [tasks, setTasks] = useState([]);
  const [showMyTasks, setShowMyTasks] = useKeptState('timesheet.addTask.showMyTasks', false);
  const [employees, setEmployees] = useState([]);

  const [selectedTask, setSelectedTask] = useState(null);
  const [selectedEmployees, setSelectedEmployees] = useState([]);
  const [assignedEmployees, setAssignedEmployees] = useState([]);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [waitingForAssignments, setWaitingForAssignments] = useState(false);
  const [loadedTask, setLoadedTask] = useState(null);
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const project = selectedProject
    ? projects.find((item) => item.id === Number(selectedProject))
    : undefined;
  const earliestTaskDate = project?.startDate > today ? project.startDate : today;
  const canScheduleTask =
    project?.startDate && project?.endDate >= addDays(earliestTaskDate, 1);
  const visibleTasks = tasks.filter(
    (task) => task.projectId === project?.id && (!showMyTasks || task.canManage),
  );
  const chosenTask = visibleTasks.find(
    (task) => task.id === selectedTask && task.canManage && task.isActive,
  );
  const assignableTaskId =
    chosenTask && taskStatus(chosenTask) === "Active" ? chosenTask.id : null;

  const loadingAssigned = assignableTaskId !== null && waitingForAssignments;

  // Determine task status

  function taskStatus(task) {
    if (!task.isActive) return "Inactive";

    return task.isEnded || task.endDate < today
      ? "Ended"
      : task.startDate > today
        ? "Upcoming"
        : "Active";
  }

  // Load the current manager, employees and assigned projects

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      api("/manager/employees"),
      api("/manager/projects"),
    ])
      .then(([people, projectList]) => {
        if (!cancelled) {
          setEmployees(people);
          setProjects(projectList);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    if (!selectedProject) return;

    let cancelled = false;

    api(`/manager/tasks?projectId=${selectedProject}`)
      .then((taskList) => {
        if (!cancelled) setTasks(taskList);
      })
      .catch((e) => {
        if (!cancelled) {
          setTasks([]);
          setError(e.message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingTasks(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedProject, refresh]);

  // Load employees already assigned to the selected task

  useEffect(() => {
    let cancelled = false;

    if (assignableTaskId === null) return;

    api(`/manager/tasks/${assignableTaskId}/employees`)
      .then((employeeIds) => {
        if (!cancelled) {
          setAssignedEmployees(employeeIds);
          setSelectedEmployees(employeeIds);
          setLoadedTask(assignableTaskId);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setWaitingForAssignments(false);
      });

    return () => {
      cancelled = true;
    };
  }, [assignableTaskId, refresh]);

  // Create a task under the selected project

  async function createTask(e) {
    e.preventDefault();

    if (busy || loading || loadingTasks) return;

    setError("");
    setMessage("");

    if (!project) {
      setError("Select a project first.");
      return;
    }

    if (!name.trim()) {
      setError("Enter a task name.");
      return;
    }

    const dateError = dateRangeError(startDate, endDate, dateKey(new Date()), project);
    if (dateError) {
      setError(dateError);
      return;
    }

    setBusy(true);

    try {
      const task = await api("/manager/tasks", "POST", {
        name: name.trim(),
        description: description.trim(),
        startDate,
        endDate,
        projectId: project.id,
      });

      reloadLists(task.startDate <= today ? task.id : null);

      setName("");
      setDescription("");
      setStartDate("");
      setEndDate("");

      setMessage("Task created successfully.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function reloadLists(id) {
    setLoading(true);
    setError("");
    setLoadingTasks(Boolean(selectedProject));
    selectTask(id);
    setRefresh((value) => value + 1);
  }

  // Select a task and clear the previous employee checks until its assignments load

  function selectTask(id) {
    setAssignedEmployees([]);
    setSelectedEmployees([]);
    setLoadedTask(null);
    setWaitingForAssignments(id !== null);
    setSelectedTask(id);
  }

  function filterTasks(myTasks) {
    setShowMyTasks(myTasks);
    if (selectedTask !== null && !chosenTask) selectTask(null);
  }

  // Check whether the assigned employees have been loaded

  const assignmentsReady =
    assignableTaskId !== null &&
    loadedTask === assignableTaskId &&
    !loadingTasks &&
    !loadingAssigned;

  // Select or deselect employees. People already on the task stay checked.

  function toggleEmployee(id) {
    if (busy || !assignmentsReady || assignedEmployees.includes(id)) return;

    setSelectedEmployees((previous) =>
      previous.includes(id)
        ? previous.filter((value) => value !== id)
        : [...previous, id],
    );
  }

  const newEmployees = selectedEmployees.filter(
    (id) => !assignedEmployees.includes(id),
  );

  const canAssign =
    assignmentsReady && newEmployees.length > 0;

  // Assign task to employees

  async function assignTask() {
    if (!canAssign || busy || loading) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await api(`/manager/tasks/${assignableTaskId}/assign`, "POST", {
        employeeIds: newEmployees,
      });

      setAssignedEmployees([...selectedEmployees]);
      setMessage("Task assigned successfully.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteTask(task) {
    if (busy || loading || !task.canManage || !task.isActive) return;
    if (!window.confirm(`Delete "${task.name}"?`)) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await api(`/manager/tasks/${task.id}`, "DELETE");

      setTasks((previous) => previous.map((item) =>
        item.id === task.id ? { ...item, isActive: false } : item,
      ));
      reloadLists(selectedTask === task.id ? null : selectedTask);
      setMessage("Task deleted successfully.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <PageHeader section="Timesheet" title="Add Task" description="Create a task under a project, pick it from the list, then assign it to employees." />

      {/* Error message */}

      {error && (
        <p role="alert" className="error-text">
          {error}{" "}
          <button
            className="btn btn-secondary btn-sm"
            disabled={busy || loading || loadingTasks || loadingAssigned}
            onClick={() => reloadLists(selectedTask)}
          >
            Reload lists
          </button>
        </p>
      )}

      <div className="ts-add-grid">
        {/* 1. Create task */}

        <section className="card">
          <h2>1. New task</h2>

          <form className="ts-form" onSubmit={createTask}>
            {/* Project dropdown */}

            <label className="field">
              Project
              <select
                className="input"
                required
                value={selectedProject}
                onChange={(e) => {
                  setSelectedProject(e.target.value);
                  selectTask(null);
                  setTasks([]);
                  setLoadingTasks(Boolean(e.target.value));
                  setStartDate("");
                  setEndDate("");
                }}
                disabled={busy || loading}
              >
                <option value="">Select an active project assigned to you</option>

                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </label>

            <div aria-live="polite">
              {project && (
                <small className="muted-text">
                  Total allocated hours: {project.totalHours ?? "Unavailable"}
                </small>
              )}
            </div>

            {!loading && !error && projects.length === 0 && (
              <small className="error-text">No active projects assigned to you.</small>
            )}

            {/* Task name */}

            <label className="field">
              Name
              <input
                className="input"
                required
                placeholder="e.g. API integration"
                maxLength="200"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={busy}
              />
            </label>

            {/* Task description */}

            <label className="field">
              Description
              <textarea
                className="input"
                rows="4"
                placeholder="What should the employee do?"
                maxLength="500"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={busy}
              />
            </label>

            <DateFields
              today={today}
              earliestDate={earliestTaskDate}
              latestDate={project?.endDate ?? undefined}
              startDate={startDate}
              endDate={endDate}
              setStartDate={setStartDate}
              setEndDate={setEndDate}
              disabled={busy || loading || !canScheduleTask}
            />
            {project && (
              <small className="muted-text">
                {project.startDate && project.endDate
                  ? `Project dates ${shortDate(project.startDate)} ${project.startDate.slice(0, 4)} – ${shortDate(project.endDate)} ${project.endDate.slice(0, 4)}.`
                  : "This project needs start and end dates before tasks can be created."}
                {project.startDate && project.endDate && !canScheduleTask &&
                  " There are no remaining dates for a new task."}
              </small>
            )}

            <div className="ts-actions">
              <button
                className="btn"
                disabled={
                  busy || loading || loadingTasks || !canScheduleTask
                }
              >
                Create task
              </button>
            </div>
          </form>
        </section>

        {/* 2. Select task */}

        <section className="card scrollable-list">
          <h2>2. Pick a task</h2>

          <div className="row ts-wrap ts-task-filters" role="group" aria-label="Filter tasks">
            <button
              type="button"
              className={`btn btn-sm ${showMyTasks ? "btn-secondary" : ""}`}
              aria-pressed={!showMyTasks}
              disabled={busy}
              onClick={() => filterTasks(false)}
            >
              All tasks
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showMyTasks ? "" : "btn-secondary"}`}
              aria-pressed={showMyTasks}
              disabled={busy}
              onClick={() => filterTasks(true)}
            >
              My tasks
            </button>
          </div>

          {!selectedProject && <p className="muted-text">Select a project first.</p>}
          {loadingTasks && <p>Loading tasks...</p>}

          {selectedProject && !loadingTasks && visibleTasks.length === 0 && (
            <p className="muted-text">No tasks to display.</p>
          )}

          <div className="ts-options">
            {visibleTasks.map((task) => {
              const status = taskStatus(task);

              return (
                <div
                  key={task.id}
                  className={`ts-option ${
                    chosenTask?.id === task.id ? "ts-option-selected" : ""
                  }`}
                >
                  {task.canManage && (
                    <input
                      id={`task-option-${task.id}`}
                      type="radio"
                      name="task"
                      checked={chosenTask?.id === task.id}
                      disabled={busy || loading || loadingTasks || status !== "Active"}
                      onChange={() => selectTask(task.id)}
                    />
                  )}

                  <div className="ts-option-body">
                    <div className="row ts-wrap">
                      {task.canManage ? (
                        <label htmlFor={`task-option-${task.id}`}>
                          <strong>{task.name}</strong>
                        </label>
                      ) : (
                        <strong>{task.name}</strong>
                      )}

                      <span className="spacer" />

                      <span className="ts-option-badges">
                        <span
                          className={`badge ${
                            status === "Active"
                              ? "badge-success"
                              : status === "Ended"
                                ? "badge-danger"
                                : status === "Upcoming" ? "badge-info" : ""
                          }`}
                        >
                          {status}
                        </span>
                        {task.canManage ? (
                          <button
                            type="button"
                            className="badge badge-danger ts-delete-badge"
                            aria-label={`Delete ${task.name}`}
                            disabled={busy || loading || loadingTasks || !task.isActive}
                            onClick={() => deleteTask(task)}
                          >
                            Delete
                          </button>
                        ) : (
                          <span className="badge">View only</span>
                        )}
                      </span>
                    </div>

                    {/* Display parent project */}

                    <small className="muted-text ts-block">
                      Project: {task.projectName}
                    </small>

                    <small className="muted-text ts-block">
                      Created by: {task.createdByName ?? "Unavailable"}
                    </small>

                    <small className="muted-text">
                      {shortDate(task.startDate)} {task.startDate.slice(0, 4)} -{" "}
                      {shortDate(task.endDate)} {task.endDate.slice(0, 4)}
                    </small>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="muted-text">
            Tasks can only be assigned between their start and end dates.
          </p>
        </section>

        {/* 3. Select employees */}

        <section className="card ts-assign-card scrollable-list">
          <h2>3. Assign to employees</h2>

          {(loading || loadingAssigned) && <p>Loading employees...</p>}

          {!loading && employees.length === 0 && (
            <p className="muted-text">No employees available.</p>
          )}

          {assignableTaskId === null && (
            <p className="muted-text">Select a task first.</p>
          )}

          <div className="ts-options">
            {employees.map((employee) => (
              <label className="ts-employee" key={employee.id}>
                <input
                  type="checkbox"
                  checked={selectedEmployees.includes(employee.id)}
                  disabled={
                    busy ||
                    loading ||
                    !assignmentsReady ||
                    assignedEmployees.includes(employee.id)
                  }
                  onChange={() => toggleEmployee(employee.id)}
                />

                {employee.name}

                <span className="spacer" />

                {assignedEmployees.includes(employee.id) && (
                  <small className="ts-success">Already assigned</small>
                )}
              </label>
            ))}
          </div>

          <div className="row ts-wrap ts-assign-footer">
            <small className="muted-text">
              {assignedEmployees.length} assigned, {newEmployees.length} newly
              selected
            </small>

            <span className="spacer" />

            <button
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => selectTask(null)}
            >
              Cancel
            </button>

            <button
              className="btn btn-sm"
              disabled={busy || loading || !canAssign}
              onClick={assignTask}
            >
              Assign task
            </button>
          </div>
        </section>
      </div>

      {/* Success popup */}

      {message && (
        <div className="modal-overlay">
          <div className="success-modal">
            <h2>Success!</h2>

            <p>{message}</p>

            <button onClick={() => setMessage("")}>OK</button>
          </div>
        </div>
      )}
    </section>
  );
}
