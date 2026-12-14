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
  const [refresh, setRefresh] = useState(0);
  const reviewInProgress = useRef(false);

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
  const [compensationType, setCompensationType] = useState("");

  const [selectedIds, setSelectedIds] = useState([]);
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

  // Count all pending requests
  const pendingCount = requests.filter(
    (request) => request.status === "Submitted",
  ).length;

  // Get selected requests
  const selectedRequests = selectableRequests.filter((request) =>
    selectedIds.includes(request.id),
  );

  // Calculate selected overtime hours
  let totalSelectedMinutes = 0;

  for (const request of selectedRequests) {
    totalSelectedMinutes += request.totalMinutes;
  }

  // Close dialogs
  function handleCloseDialog() {
    if (reviewInProgress.current) return;
    setActiveDialog(null);
    setViewedRequest(null);
  }

  // Change project filter
  function handleProjectChange(e) {
    setSelectedProject(e.target.value);
    setSelectedIds([]);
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
    setCompensationType("");
    setSelectedIds([]);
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
        if (previous.includes(id)) {
          return previous;
        }

        return [...previous, id];
      });
    } else {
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
  async function reviewRequests(action, details) {
    if (reviewInProgress.current || loading || selectedRequests.length === 0) return;
    reviewInProgress.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await api(`/manager/${action}`, "POST", {
        requestIds: selectedRequests.map((request) => request.id),
        ...details,
      });
      setMessage(result.message);
      setSelectedIds([]);
      setLoading(true);
      setRefresh((value) => value + 1);
    } catch (error) {
      setError(error.message);
    } finally {
      reviewInProgress.current = false;
      setBusy(false);
      setActiveDialog(null);
    }
  }

  function handleRejectRequests(rejectionReason) {
    return reviewRequests("reject", { rejectionReason });
  }

  function handleApproveRequests() {
    return reviewRequests("approve", { compensationType });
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
              onChange={handleProjectChange}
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

          {/* Compensation Type */}
          <div className={`${styles.filterField} flex-1 min-w-[150px]`}>
            <label htmlFor="compensationType" className={styles.fieldLabel}>
              Compensation Type
            </label>

            <select
              id="compensationType"
              className={styles.filterControl}
              value={compensationType}
              onChange={(e) => setCompensationType(e.target.value)}
            >
              <option value="">Select type</option>
              <option value="Paid">Paid</option>
              <option value="TimeOff">Time Off</option>
            </select>
          </div>

          {/* Clear Filters Button */}
          <button
            type="button"
            onClick={handleClearFilters}
            className={`${styles.managerActionButton} border border-(--border) bg-(--surface) text-(color:--text)`}
          >
            Clear filters
          </button>

          {/* Approve Button */}
          <button
            type="button"
            onClick={() => setActiveDialog("approve")}
            disabled={loading || busy || selectedRequests.length === 0 || compensationType === ""}
            className={`${styles.managerActionButton} bg-(--success) text-white`}
          >
            Approve
          </button>

          {/* Reject Button */}
          <button
            type="button"
            onClick={() => setActiveDialog("reject")}
            disabled={loading || busy || selectedRequests.length === 0}
            className={`${styles.managerActionButton} bg-(--danger) text-white`}
          >
            Reject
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
                    disabled={selectableRequests.length === 0}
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
                      disabled={request.status !== "Submitted"}
                      aria-label={`Select ${request.employeeName}'s request`}
                      onChange={(e) =>
                        handleSelectRequest(request.id, e.target.checked)
                      }
                    />
                  </td>

                  <td className={`${styles.tableCell} font-semibold`}>
                    {request.employeeName}
                  </td>

                  <td className={styles.tableCell}>{request.projectName ?? "—"}</td>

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
                    {request.compensationType === "TimeOff"
                      ? "Time Off"
                      : request.compensationType || "—"}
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
                    {loading ? "Loading overtime requests…" : "No overtime requests found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}

        {/* Request Preview */}
        {activeDialog === "preview" && viewedRequest && (
          <OvertimeRequestPreview
            request={viewedRequest}
            onClose={handleCloseDialog}
          />
        )}

        {/* Approval Dialog */}
        {activeDialog === "approve" && (
          <OvertimeApprovalDialog
            selectedCount={selectedRequests.length}
            totalMinutes={totalSelectedMinutes}
            compensationType={compensationType}
            onClose={handleCloseDialog}
            onConfirm={handleApproveRequests}
          />
        )}

        {/* Rejection Dialog */}
        {activeDialog === "reject" && (
          <OvertimeRejection
            selectedCount={selectedRequests.length}
            totalMinutes={totalSelectedMinutes}
            onClose={handleCloseDialog}
            onConfirm={handleRejectRequests}
          />
        )}
      </div>
    </div>
  );
}
