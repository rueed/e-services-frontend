import { useEffect, useRef, useState } from "react";
import { api } from "./OvertimeApi";
import OvertimeRequestPreview from "./OverTimeRequestPreview";
import OvertimeApprovalDialog from "./OvertimeApprovalDialog";
import OvertimeRejection from "./OvertimeRejection";
import { styles } from "./OvertimeStyles";

export default function ManagerOvertime() {
  // States
  const [activeDialog, setActiveDialog] = useState(null);

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(false);
  const reviewInProgress = useRef(false);

  const [requestDecisions, setRequestDecisions] = useState({});
  const [rejectionTargets, setRejectionTargets] = useState([]);
  useEffect(() => {
    const controller = new AbortController();

    api("/manager/requests", "GET", undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setRequests(data);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [refresh]);

  const projectsById = new Map();

  //getting the project objects form the rquests and store it in the projectsById so then we will be to extract it in the projects object
  for (const request of requests) {
    if (request.projectId != null) {
      projectsById.set(request.projectId, {
        id: request.projectId,
        name: request.projectName,
      });
    }
  }
  const projects = [...projectsById.values()];
  const [selectedProject, setSelectedProject] = useState("");

  const [selectedStatus, setSelectedStatus] = useState("");
  const [bulkAction, setBulkAction] = useState("");

  const [selectedIds, setSelectedIds] = useState([]); // the manager selected using the checkbox
  const [viewedRequest, setViewedRequest] = useState(null);

  // Filter requests by project and status
  const filteredRequests = requests.filter((request) => {
    const matchesProject =
      selectedProject === "" || request.projectId === Number(selectedProject);

    const matchesStatus =
      selectedStatus === "" || request.status === selectedStatus;

    return matchesProject && matchesStatus;
  });

  // Only submitted requests can be selected
  const selectableRequests = filteredRequests.filter(
    (request) => request.status === "Submitted",
  );

  // Count all pending requests ( have the submitted status)
  const pendingCount = requests.filter(
    (request) => request.status === "Submitted",
  ).length;

  // Get selected requests
  const selectedRequests = selectableRequests.filter((request) =>
    selectedIds.includes(request.id),
  );

  const selectedDecisions = [];
  for (const request of selectedRequests) {
    const decision = requestDecisions[request.id];
    if (decision) selectedDecisions.push(decision);
  }
  let rejectionMinutes = 0;
  for (const request of rejectionTargets) {
    rejectionMinutes += request.totalMinutes;
  }

  // Keep decisions local until the manager submits the whole selected list.
  // action : TimeOff , paid , reject or ""
  function saveDecision(targets, action, rejectionReason) {
    setRequestDecisions((previous) => {
      const next = { ...previous };//cant edit directtly on the state

      for (const request of targets) {
        if (action === "") {
          delete next[request.id];
        } else {
          next[request.id] = { requestId: request.id, action, rejectionReason };
        }
      }
      return next;
    });
  }

  function chooseDecision(targets, action) {
    if (action === "Reject") {
      setRejectionTargets(targets);
      setActiveDialog("reject");
      return;
    }

    saveDecision(targets, action, null);
  }

  function handleRejectRequests(reason) {
    saveDecision(rejectionTargets, "Reject", reason);
    handleCloseDialog();
  }
  // Close dialogs
  function handleCloseDialog() {
    if (reviewInProgress.current) return;
    setActiveDialog(null);
    setViewedRequest(null);
    setRejectionTargets([]);
  }

  // Change project filter
  function handleProjectChange(e) {
    setSelectedProject(e.target.value);
    setSelectedIds([]);//clear the selection of previous selected project
  }

  // Change status filter
  function handleStatusChange(e) {
    setSelectedStatus(e.target.value);
    setSelectedIds([]);
  }

  // Clear filters
  function handleClearFilters() {
    setSelectedProject("");
    setSelectedStatus("");
    setBulkAction("");
    setSelectedIds([]);
    setRequestDecisions({});

  }

  // Select all visible submitted requests
  function handleSelectAll(e) {
    if (e.target.checked) {
      const ids = selectableRequests.map((request) => request.id);
      setSelectedIds(ids);
    } else {
      setSelectedIds([]);
    }
  }

  // Select an individual request
  function handleSelectRequest(id, checked) {
    if (checked) {
      setSelectedIds((previous) => {
        //latest value of the selectedIds
        if (previous.includes(id)) {
          //to prevent the dublicates
          return previous;
        }

        return [...previous, id];
      });
    } else {
      //if the checkbox is unchecked
      setSelectedIds((previous) => previous.filter((item) => item !== id));
    }
  }

  // Open request preview
  function handleViewRequest(request) {
    setViewedRequest(request);
    setActiveDialog("preview");
  }

  // Status styling
  function getStatusStyle(status) {
    if (status === "Submitted") {
      return "bg-[#fff5df] text-[#a66c00]";
    }

    if (status === "Approved") {
      return "bg-[#e8f5ed] text-(color:--success)";
    }

    if (status === "Rejected") {
      return "bg-[#fcebec] text-(color:--danger)";
    }

    return "";
  }
  function areAllRequestsSelected() {
    // means no requests with state submitted
    if (selectableRequests.length === 0) {
      return false;
    }
    // we cant select a request that it is not included in the selectable Requests
    for (const request of selectableRequests) {
      if (!selectedIds.includes(request.id)) {
        return false;
      }
    }

    return true;
  }
  function openConfirmation() {
    if (reviewInProgress.current || loading || selectedDecisions.length === 0) return;
    setError("");
    setActiveDialog("confirm");
  }

  async function submitDecisions() {
    if (activeDialog !== "confirm" || reviewInProgress.current || loading || selectedDecisions.length === 0) {
      return;
    }

    reviewInProgress.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await api("/manager/review", "POST", {
        decisions: selectedDecisions,
      });

      setMessage(result.message);
      setActiveDialog(null);
      setRequestDecisions((previous) => {
        const remaining = { ...previous };
        for (const decision of selectedDecisions) {
          delete remaining[decision.requestId];
        }
        return remaining;
      });
      setSelectedIds([]);
      setBulkAction("");
      setLoading(true);
      setRefresh((value) => !value);
    } catch (error) {
      setError(error.message);
    } finally {
      reviewInProgress.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="w-full">
      <div className="rounded-(--radius) border border-(--border) bg-(--surface) p-6 [box-shadow:var(--shadow)]">
        {/* Page Heading */}
        <h2 className="m-0! text-[26px]! font-semibold">
          Employees Overtime Requests
        </h2>

        <p className={styles.mutedText}>
          Manage and review overtime requests submitted by your employees.
        </p>

        {/* Filters and Action Buttons */}
        <div className="flex flex-wrap items-end gap-3 mt-6">
          {/* Project Filter */}
          <div className={`${styles.filterField} flex-1 min-w-[150px]`}>
            <label htmlFor="project" className={styles.fieldLabel}>
              Project
            </label>

            <select
              id="project"
              className={styles.filterControl}
              value={selectedProject}
              onChange={handleProjectChange}//change the value of the selectedProject and add it's id to the selectedProjectsIDs
            >
              <option value="">All projects</option>

              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className={`${styles.filterField} flex-1 min-w-[150px]`}>
            <label htmlFor="status" className={styles.fieldLabel}>
              Status
            </label>

            <select
              id="status"
              className={styles.filterControl}
              value={selectedStatus}
              onChange={handleStatusChange}
            >
              <option value="">All statuses</option>
              <option value="Submitted">Submitted</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          {/* Apply one decision to checked requests. */}
          <div className={`${styles.filterField} flex-1 min-w-[150px]`}>
            <label htmlFor="bulkAction" className={styles.fieldLabel}>
              action
            </label>
            <select
              id="bulkAction"
              className={styles.filterControl}
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value)}
              disabled={busy || loading}
            >
              <option value="">Select action</option>
              <option value="Paid">Paid</option>
              <option value="TimeOff">Time Off</option>
              <option value="Reject">Reject</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => chooseDecision(selectedRequests, bulkAction)}
            disabled={
              loading ||
              busy ||
              selectedRequests.length === 0 ||
              bulkAction === ""
            }
            className={`${styles.managerActionButton} border border-(--border) bg-(--surface) text-(color:--text)`}
          >
            Apply to selected
          </button>
          {/* Clear Filters Button */}
          <button
            type="button"
            onClick={handleClearFilters}//clears selected project , status , bulk action , and selectedIds
            className={`${styles.managerActionButton} border border-(--border) bg-(--surface) text-(color:--text)`}
          >
            Clear filters
          </button>

          <button
            type="button"
            onClick={openConfirmation}
            disabled={loading || busy || selectedDecisions.length === 0}
            className={`${styles.managerActionButton} bg-(--success) text-white`}
          >
            Submit Decisions ({selectedDecisions.length})
          </button>
        </div>

        {/* Selection Information */}
        <div className="flex items-center justify-between mt-5 mb-3 rounded-(--radius-sm) border border-(--border) bg-(--bg) px-4 py-3">
          <span className="text-[14px] text-(color:--text-muted)">
            <strong>{selectedRequests.length}</strong> requests selected
          </span>

          <span className="text-[14px] font-medium text-(color:--warning)">
            {pendingCount} pending review
          </span>
        </div>

        {/* Overtime Requests Table */}
        <div className="w-full overflow-x-auto rounded-(--radius-sm) border border-(--border)">
          <table className="w-full min-w-[900px] border-collapse">
            {/* Table Header */}
            <thead>
              <tr>
                <th className={styles.tableHeader}>
                  <input
                    type="checkbox"
                    className={styles.tableCheckbox}
                    onChange={handleSelectAll}
                    disabled={
                      busy || loading || selectableRequests.length === 0
                    }
                    checked={areAllRequestsSelected()}
                  />
                </th>

                <th className={styles.tableHeader}>Employee</th>
                <th className={styles.tableHeader}>Project</th>
                <th className={styles.tableHeader}>Period</th>
                <th className={styles.tableHeader}>Hours</th>
                <th className={styles.tableHeader}>Status</th>
                <th className={styles.tableHeader}>Compensation</th>
                <th className={styles.tableHeader}>Action</th>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody>
              {filteredRequests.map((request) => (
                <tr key={request.id} className="hover:bg-(--bg)">
                  <td className={styles.tableCell}>
                    <input
                      type="checkbox"
                      className={styles.tableCheckbox}
                      checked={selectedIds.includes(request.id)}
                      disabled={
                        busy || loading || request.status !== "Submitted"
                      }
                      aria-label={`Select ${request.employeeName}'s request`}
                      onChange={(e) =>
                        handleSelectRequest(request.id, e.target.checked)
                      }
                    />
                  </td>

                  <td className={`${styles.tableCell} font-semibold`}>
                    {request.employeeName}
                  </td>

                  <td className={styles.tableCell}>
                    {request.projectName ?? "—"}
                  </td>

                  <td className={styles.tableCell}>
                    {request.startDate} - {request.endDate}
                  </td>

                  <td className={styles.tableCell}>
                    {(request.totalMinutes / 60).toFixed(2)}
                  </td>

                  <td className={styles.tableCell}>
                    <span
                      className={`rounded-full px-3 py-1 text-[12px] font-medium ${getStatusStyle(request.status)}`}
                    >
                      {request.status}
                    </span>
                  </td>

                  <td className={styles.tableCell}>
                    {request.status === "Submitted" ? (
                      <select
                        className={styles.fieldControl}
                        disabled={busy || loading}
                        value={requestDecisions[request.id]?.action ?? ""}
                        onChange={(e) =>
                          chooseDecision([request], e.target.value)
                        }
                      >
                        <option value="">Select action</option>
                        <option value="Paid">Paid</option>
                        <option value="TimeOff">Time Off</option>
                        <option value="Reject">Reject</option>
                      </select>
                    ) : (
                      ((request.compensationType === "TimeOff"
                        ? "Time Off"
                        : request.compensationType) ?? "—")
                    )}
                  </td>
                  <td className={styles.tableCell}>
                    <button
                      type="button"
                      className={styles.viewButton}
                      onClick={() => handleViewRequest(request)}
                    >
                      View request
                    </button>
                  </td>
                </tr>
              ))}

              {/* Empty Table */}
              {filteredRequests.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="py-8 text-center text-[14px] text-(color:--text-muted)"
                  >
                    {loading
                      ? "Loading overtime requests…"
                      : "No overtime requests found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {error && activeDialog !== "confirm" && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}

        {/* Request Preview */}
        {activeDialog === "preview" && viewedRequest && (
          <OvertimeRequestPreview
            request={viewedRequest}
            onClose={handleCloseDialog}
          />
        )}

        {activeDialog === "confirm" && (
          <OvertimeApprovalDialog
            decisions={selectedDecisions}
            busy={busy}
            error={error}
            onClose={handleCloseDialog}
            onConfirm={submitDecisions}
          />
        )}

        {/* Rejection Dialog */}
        {activeDialog === "reject" && (
          <OvertimeRejection
            selectedCount={rejectionTargets.length}
            totalMinutes={rejectionMinutes}
            onClose={handleCloseDialog}
            onConfirm={handleRejectRequests}
          />
        )}
      </div>
    </div>
  );
}
