import { MonthNavigation } from "./MonthNavigation";
import OvertimePeriodOverview from "../overtime-period/OvertimePeriodOverview";
import { useOvertimePage } from "./useOvertimePage";
import { useRef, useState } from "react";
import { api } from "./OvertimeApi";
import OvertimeRequestPreview from "./OverTimeRequestPreview";
import OvertimeApprovalDialog from "./OvertimeApprovalDialog";
import OvertimeRejection from "./OvertimeRejection";
import { styles } from "./OvertimeStyles";
import { useKeptState } from "../../hooks/useKeptState.js";

export default function ManagerOvertime() {
  // States
  const [activeDialog, setActiveDialog] = useState(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const reviewInProgress = useRef(false);

  const [requestDecisions, setRequestDecisions] = useKeptState('overtime.manager.requestDecisions', {});
  const [returnTargets, setReturnTargets] = useState([]);
  const [bulkDecision, setBulkDecision] = useKeptState('overtime.manager.bulkDecision', "");
  const [bulkCompensation, setBulkCompensation] = useKeptState('overtime.manager.bulkCompensation', "");

  const [selectedIds, setSelectedIds] = useKeptState('overtime.manager.selectedIds', []); // the manager selected using the checkbox
  const [viewedRequest, setViewedRequest] = useState(null);

  function clearSelection() {
    setSelectedIds([]);
    setRequestDecisions({});
    setBulkDecision("");
    setBulkCompensation("");
    setError("");
  }

  const { requests: filteredRequests, projects, loading, error: loadError, filters, changeFilters } =
    useOvertimePage("/manager/requests", { projectId: "" }, clearSelection,
      Boolean(activeDialog || busy || selectedIds.length ||
        Object.values(requestDecisions).some(draft => draft.decision)));

  // Get selected requests
  const selectedRequests = filteredRequests.filter((request) =>
    selectedIds.includes(request.id),
  );
  const allLocked = selectedRequests.length > 0 &&
    selectedRequests.every((request) => request.compensationType);

  // The review API uses the compensation type as the approval action.
  const selectedDecisions = [];
  for (const request of selectedRequests) {
    const draft = requestDecisions[request.id];
    if (!draft) continue;

    const compensation = request.compensationType ?? draft.compensation;
    if (draft.decision === "Approve" && (compensation === "Paid" || compensation === "TimeOff")) {
      selectedDecisions.push({
        requestId: request.id,
        action: compensation,
        returnReason: null,
      });
    } else if (draft.decision === "Return" && draft.returnReason?.trim()) {
      selectedDecisions.push({
        requestId: request.id,
        action: "Return",
        returnReason: draft.returnReason,
      });
    }
  }

  const returnMinutes = returnTargets.reduce((sum, request) => sum + request.totalMinutes, 0);

  function saveDraft(targets, decision, compensation = "", returnReason = "") {
    setRequestDecisions((previous) => {
      const next = { ...previous };
      for (const request of targets) {
        next[request.id] = { decision, compensation, returnReason };
      }
      return next;
    });
  }

  function chooseDecision(targets, decision, compensation = "") {
    if (decision === "Return") {
      setReturnTargets(targets);
      setActiveDialog("return");
      return;
    }
    saveDraft(targets, decision, compensation);
  }

  function handleReturnRequests(reason) {
    saveDraft(returnTargets, "Return", "", reason.trim());
    // a completed return is selected for submission, like a completed approval
    for (const request of returnTargets) handleSelectRequest(request.id, true);
    handleCloseDialog();
  }

  // Close dialogs
  function handleCloseDialog() {
    if (reviewInProgress.current) return;
    setActiveDialog(null);
    setViewedRequest(null);
    setReturnTargets([]);
  }

  // Select all visible submitted requests
  function handleSelectAll(e) {
    if (e.target.checked) {
      const ids = filteredRequests.map((request) => request.id);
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

  function areAllRequestsSelected() {
    // means no requests with state submitted
    if (filteredRequests.length === 0) {
      return false;
    }
    // we cant select a request that it is not included in the selectable Requests
    for (const request of filteredRequests) {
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
      clearSelection();
    } catch (error) {
      setError(error.message);
    } finally {
      reviewInProgress.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="w-full">
      <OvertimePeriodOverview />
      <div className="rounded-(--radius) border border-(--border) bg-(--surface) p-6 ot-card">
        {/* Page Heading */}
        <h2 className="m-0! text-[26px]! font-semibold">
          Employees Overtime Requests
        </h2>
        <MonthNavigation month={filters.month} onChange={(month) => changeFilters({ month })} />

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
              value={filters.projectId}
              onChange={(event) => changeFilters({ projectId: event.target.value })}
            >
              <option value="">All projects</option>

              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => changeFilters({ projectId: "" })}
            className={`${styles.managerActionButton} border border-(--border) bg-(--surface) text-(color:--text)`}
          >
            Clear filters
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-3">
          <div className={`${styles.filterField} flex-1 min-w-[170px]`}>
            <label htmlFor="bulkDecision" className={styles.fieldLabel}>Decision</label>
            <select
              id="bulkDecision"
              className={styles.filterControl}
              value={bulkDecision}
              onChange={(event) => {
                setBulkDecision(event.target.value);
                setBulkCompensation("");
              }}
              disabled={busy || loading}
            >
              <option value="">Select decision</option>
              <option value="Approve">Approve</option>
              <option value="Return">Return to Employee</option>
            </select>
          </div>

          <div className={`${styles.filterField} flex-1 min-w-[190px]`}>
            <label htmlFor="bulkCompensation" className={styles.fieldLabel}>Compensation Type</label>
            <select
              id="bulkCompensation"
              className={styles.filterControl}
              value={allLocked ? "" : bulkCompensation}
              onChange={(event) => setBulkCompensation(event.target.value)}
              disabled={busy || loading || bulkDecision !== "Approve" || allLocked}
            >
              <option value="">
                {allLocked ? "Keep assigned compensation" : "Select compensation"}
              </option>
              <option value="Paid">Paid</option>
              <option value="TimeOff">Time Off</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => chooseDecision(selectedRequests, bulkDecision, bulkCompensation)}
            disabled={
              loading || busy || !selectedRequests.length || !bulkDecision ||
              (bulkDecision === "Approve" && !allLocked && !bulkCompensation)
            }
            className={`${styles.managerActionButton} border border-(--border) bg-(--surface) text-(color:--text)`}
          >
            Apply to selected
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

          <span className="text-[14px] font-semibold text-(color:--warning)">
            {filteredRequests.length} pending review
          </span>
        </div>

        {/* Overtime Requests Table */}
        <p className={styles.mutedText}>Select all applies only to eligible requests in the filtered list. Changing the month or filters clears drafts.</p>
        <div className="w-full overflow-x-auto rounded-(--radius-sm) border border-(--border)">
          <table className="w-full min-w-[900px] border-collapse">
            {/* Table Header */}
            <thead>
              <tr>
                <th className={styles.tableHeader}>
                  <input
                    type="checkbox"
                    className={styles.tableCheckbox}
                    aria-label="Select all requests in the filtered list"
                    onChange={handleSelectAll}
                    disabled={
                      busy || loading || filteredRequests.length === 0
                    }
                    checked={areAllRequestsSelected()}
                  />
                </th>

                <th className={styles.tableHeader}>Employee</th>
                <th className={styles.tableHeader}>Project</th>
                <th className={styles.tableHeader}>Period</th>
                <th className={styles.tableHeader}>Hours</th>
                <th className={styles.tableHeader}>Status</th>
                <th className={styles.tableHeader}>Decision</th>
                <th className={styles.tableHeader}>Compensation</th>
                <th className={styles.tableHeader}>Action</th>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody>
              {filteredRequests.map((request) => {
                const draft = returnTargets.includes(request)
                  ? { decision: "Return", compensation: "" }
                  : requestDecisions[request.id];
                return (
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
                      {request.startDateTime.slice(0, 10)} - {request.endDateTime.slice(0, 10)}
                    </td>

                    <td className={styles.tableCell}>
                      {(request.totalMinutes / 60).toFixed(2)}
                    </td>

                    <td className={styles.tableCell}>
                      <span
                        className="rounded-full px-3 py-1 text-[12px] font-semibold bg-[#dbe6f5] text-[#0b3a78]"
                      >
                        {request.status}
                      </span>
                    </td>

                    <td className={styles.tableCell}>
                      <select
                        aria-label={`Decision for request ${request.id}`}
                        className={`${styles.fieldControl} min-w-[175px]`}
                        disabled={busy || loading}
                        value={draft?.decision ?? ""}
                        onChange={(event) => {
                          const decision = event.target.value;
                          chooseDecision([request], decision);
                          if (decision === "Approve" && request.compensationType) {
                            handleSelectRequest(request.id, true);
                          }
                        }}
                      >
                        <option value="">Select decision</option>
                        <option value="Approve">Approve</option>
                        <option value="Return">Return to Employee</option>
                      </select>
                    </td>
                    <td className={styles.tableCell}>
                      <select
                        aria-label={`Compensation for request ${request.id}`}
                        className={`${styles.fieldControl} min-w-[195px]`}
                        disabled={busy || loading || Boolean(request.compensationType) || draft?.decision !== "Approve"}
                        value={request.compensationType ?? draft?.compensation ?? ""}
                        onChange={(event) => {
                          const compensation = event.target.value;
                          saveDraft([request], "Approve", compensation);
                          if (compensation) handleSelectRequest(request.id, true);
                        }}
                      >
                        <option value="">Select compensation</option>
                        <option value="Paid">Paid</option>
                        <option value="TimeOff">Time Off</option>
                      </select>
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
                );
              })}

              {/* Empty Table */}
              {filteredRequests.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="py-8 text-center text-[14px] text-(color:--text-muted)"
                  >
                    {loading
                      ? "Loading overtime requests…"
                      : loadError || "No overtime requests found."}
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
            historyPath={`/manager/requests/${viewedRequest.id}/history`}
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

        {/* Return Dialog */}
        {activeDialog === "return" && (
          <OvertimeRejection
            isReturn
            returnToEmployee
            selectedCount={returnTargets.length}
            totalMinutes={returnMinutes}
            onClose={handleCloseDialog}
            onConfirm={handleReturnRequests}
          />
        )}
      </div>
    </div>
  );
}
