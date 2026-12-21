import { useEffect, useState } from "react";
import DateFields from "./DateFields";
import { api } from "./timesheetApi";

import { dateKey, dateRangeError, shortDate } from "./helpers";
import { useKeptState } from "../../hooks/useKeptState.js";

export default function AddProject() {
  const today = dateKey(new Date());
  const [startDate, setStartDate] = useKeptState('timesheet.addProject.startDate', "");
  const [endDate, setEndDate] = useKeptState('timesheet.addProject.endDate', "");
  const [name, setName] = useKeptState('timesheet.addProject.name', "");
  const [description, setDescription] = useKeptState('timesheet.addProject.description', "");
  const [totalHours, setTotalHours] = useKeptState('timesheet.addProject.totalHours', "");

  const [projects, setProjects] = useState([]);
  const [managers, setManagers] = useState([]);

  const [selectedProject, setSelectedProject] = useState(null);
  const [selectedManagers, setSelectedManagers] = useState([]);
  const [assignedManagers, setAssignedManagers] = useState([]);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingAssigned, setLoadingAssigned] = useState(false);
  const [loadedProject, setLoadedProject] = useState(null);
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  // Load projects and managers

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      api("/projectmanager/projects"),
      api("/projectmanager/managers"),
    ])
      .then(([projectList, managerList]) => {
        if (!cancelled) {
          setProjects(projectList);
          setManagers(managerList);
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

  // Load managers already assigned to the selected project

  useEffect(() => {
    let cancelled = false;

    if (selectedProject === null) return;

    api(`/projectmanager/projects/${selectedProject}/managers`)
      .then((managerIds) => {
        if (!cancelled) {
          setAssignedManagers(managerIds);
          setSelectedManagers(managerIds);
          setLoadedProject(selectedProject);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingAssigned(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedProject, refresh]);

  // Create project

  async function createProject(e) {
    e.preventDefault();

    if (busy || loading) return;

    setError("");
    setMessage("");

    if (
      !name.trim() ||
      !Number.isInteger(Number(totalHours)) ||
      Number(totalHours) <= 0
    ) {
      setError(
        "Enter a project name and total hours as a positive whole number.",
      );
      return;
    }

    const dateError = dateRangeError(startDate, endDate, dateKey(new Date()));
    if (dateError) {
      setError(dateError);
      return;
    }

    setBusy(true);

    try {
      const project = await api("/projectmanager/projects", "POST", {
        name: name.trim(),
        description: description.trim(),
        totalHours: Number(totalHours),
        startDate,
        endDate,
      });

      setProjects((previous) => [project, ...previous]);

      selectProject(project.id);

      setName("");
      setDescription("");
      setTotalHours("");
      setStartDate("");
      setEndDate("");

      setMessage("Project created successfully.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function reloadLists(id) {
    setLoading(true);
    setError("");
    selectProject(id);
    setRefresh((value) => value + 1);
  }

  // Select a project

  function selectProject(id) {
    setAssignedManagers([]);
    setSelectedManagers([]);
    setLoadedProject(null);
    setLoadingAssigned(id !== null);
    setSelectedProject(id);
  }

  // Check whether the assigned managers have been loaded

  const assignmentsReady =
    selectedProject !== null &&
    loadedProject === selectedProject &&
    !loadingAssigned;

  // Select or deselect managers

  function toggleManager(id) {
    if (busy || !assignmentsReady || assignedManagers.includes(id)) return;

    setSelectedManagers((previous) =>
      previous.includes(id)
        ? previous.filter((value) => value !== id)
        : [...previous, id],
    );
  }

  // Find the selected project

  const chosenProject = projects.find(
    (project) => project.id === selectedProject,
  );

  // Managers who are newly selected

  const newManagers = selectedManagers.filter(
    (id) => !assignedManagers.includes(id),
  );

  // Check whether assignment is allowed

  const canAssign =
    chosenProject &&
    chosenProject.isActive &&
    assignmentsReady &&
    newManagers.length > 0;

  // Assign project to managers

  async function assignProject() {
    if (!canAssign || busy || loading) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await api(`/projectmanager/projects/${selectedProject}/assign`, "POST", {
        managerIds: newManagers,
      });

      setAssignedManagers([...selectedManagers]);

      setMessage("Project assigned successfully.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeManagerAssignment(manager) {
    if (busy || loading || !assignmentsReady) return;
    if (!window.confirm(`Remove ${manager.name} from "${chosenProject.name}"?`)) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await api(`/projectmanager/projects/${selectedProject}/managers/${manager.id}`, "DELETE");
      setAssignedManagers((previous) => previous.filter((id) => id !== manager.id));
      setSelectedManagers((previous) => previous.filter((id) => id !== manager.id));
      setMessage("Manager assignment removed.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteProject(project) {
    if (busy || loading) return;
    if (
      !window.confirm(
        `Delete project "${project.name}" and deactivate its tasks?`,
      )
    )
      return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await api(`/projectmanager/projects/${project.id}`, "DELETE");

      setProjects((previous) => previous.filter(({ id }) => id !== project.id));
      reloadLists(selectedProject === project.id ? null : selectedProject);
      setMessage("Project deleted successfully.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  // Cancel selection

  function cancelSelection() {
    selectProject(null);
  }

  return (
    <section>
      <h1>Add Project</h1>

      <p className="muted-text">
        Create a project, pick it from the list, then assign it to managers.
      </p>

      {/* Error message */}

      {error && (
        <p role="alert" className="error-text">
          {error}{" "}
          <button
            className="btn btn-secondary btn-sm"
            disabled={busy || loading || loadingAssigned}
            onClick={() => reloadLists(selectedProject)}
          >
            Reload lists
          </button>
        </p>
      )}

      <div className="ts-add-grid">
        {/* 1. Create project */}

        <section className="card">
          <h2>1. New project</h2>

          <form className="ts-form" onSubmit={createProject}>
            <label className="field">
              Name
              <input
                className="input"
                required
                placeholder="e.g. Timesheet System"
                maxLength="200"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={busy}
              />
            </label>

            <label className="field">
              Description
              <textarea
                className="input"
                rows="4"
                placeholder="Describe the project"
                maxLength="500"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={busy}
              />
            </label>

            <label className="field">
              Total hours
              <input
                className="input"
                type="number"
                required
                min="1"
                step="1"
                placeholder="e.g. 160"
                value={totalHours}
                onChange={(e) => setTotalHours(e.target.value)}
                disabled={busy}
              />
            </label>

            <small className="muted-text">
              Enter the estimated hours required to complete the project.
            </small>

            <DateFields
              today={today}
              startDate={startDate}
              endDate={endDate}
              setStartDate={setStartDate}
              setEndDate={setEndDate}
              disabled={busy}
            />

            <div className="ts-actions">
              <button className="btn" disabled={busy || loading}>
                Create project
              </button>
            </div>
          </form>
        </section>

        {/* 2. Select project */}

        <section className="card scrollable-list">
          <h2>2. Pick a project</h2>

          {loading && <p>Loading projects...</p>}

          {!loading && projects.length === 0 && (
            <p className="muted-text">No projects available.</p>
          )}

          <div className="ts-options">
            {projects.map((project) => (
              <div
                key={project.id}
                className={`ts-option ${
                  selectedProject === project.id ? "ts-option-selected" : ""
                }`}
              >
                <input
                  id={`project-option-${project.id}`}
                  type="radio"
                  name="project"
                  checked={selectedProject === project.id}
                  disabled={busy || loading || !project.isActive}
                  onChange={() => selectProject(project.id)}
                />

                <div className="ts-option-body">
                  <div className="row ts-wrap">
                    <label htmlFor={`project-option-${project.id}`}>
                      <strong>{project.name}</strong>
                    </label>

                    <span className="spacer" />

                    <span className="ts-option-badges">
                      <span
                        className={`badge ${
                          project.isActive ? "badge-success" : "badge-danger"
                        }`}
                      >
                        {project.isActive ? "Active" : "Inactive"}
                      </span>
                      <button
                        type="button"
                        className="badge badge-danger ts-delete-badge"
                        aria-label={`Delete ${project.name}`}
                        disabled={busy || loading}
                        onClick={() => deleteProject(project)}
                      >
                        Delete
                      </button>
                    </span>
                  </div>

                  <small className="muted-text ts-block">
                    {project.description}
                  </small>

                  <small className="muted-text ts-block">
                    Total hours: {project.totalHours}
                  </small>
                  <small className="muted-text ts-block">
                    Start date:{" "}
                    {project.startDate ? (
                      <time dateTime={project.startDate}>
                        {shortDate(project.startDate)}{" "}
                        {project.startDate.slice(0, 4)}
                      </time>
                    ) : (
                      "Unavailable"
                    )}
                  </small>
                  <small className="muted-text ts-block">
                    End date:{" "}
                    {project.endDate ? (
                      <time dateTime={project.endDate}>
                        {shortDate(project.endDate)}{" "}
                        {project.endDate.slice(0, 4)}
                      </time>
                    ) : (
                      "Unavailable"
                    )}
                  </small>
                </div>
              </div>
            ))}
          </div>

          <p className="muted-text">
            Only active projects can be assigned to managers.
          </p>
        </section>

        {/* 3. Select managers */}

        <section className="card ts-assign-card scrollable-list">
          <h2>3. Assign to managers</h2>

          {(loading || loadingAssigned) && <p>Loading managers...</p>}

          {!loading && managers.length === 0 && (
            <p className="muted-text">No managers available.</p>
          )}

          {selectedProject === null && (
            <p className="muted-text">Select a project first.</p>
          )}

          <div className="ts-options">
            {managers.map((manager) => (
              <div className="ts-employee" key={manager.id}>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={selectedManagers.includes(manager.id)}
                    disabled={
                      busy ||
                      loading ||
                      !assignmentsReady ||
                      assignedManagers.includes(manager.id)
                    }
                    onChange={() => toggleManager(manager.id)}
                  />
                  {manager.name}
                </label>

                <span className="spacer" />

                {assignedManagers.includes(manager.id) && (
                  <>
                    <small className="ts-success">Already assigned</small>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy || loading || !assignmentsReady}
                      onClick={() => removeManagerAssignment(manager)}
                      aria-label={`Remove ${manager.name} from the project`}
                    >
                      Remove
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>

          {/* Assignment footer */}

          <div className="row ts-wrap ts-assign-footer">
            <small className="muted-text">
              {assignedManagers.length} assigned, {newManagers.length} newly
              selected
            </small>

            <span className="spacer" />

            <button
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={cancelSelection}
            >
              Cancel
            </button>

            <button
              className="btn btn-sm"
              disabled={busy || loading || !canAssign}
              onClick={assignProject}
            >
              Assign project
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
