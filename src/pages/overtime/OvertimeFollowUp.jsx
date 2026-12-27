import OvertimePagination, { MonthNavigation } from "./OvertimePagination";
import { useOvertimePage, jordanMonth } from "./useOvertimePage";
import { useEffect, useRef, useState } from "react";
import { api } from "./OvertimeApi";
import { useAuth } from "../../context/AuthContext";
import { findFollowUp } from "./findFollowUp.js";
import { useOutletContext } from "react-router-dom";
import { lastApprovalSeen, seenApprovalIds, useApprovalUpdates } from "./useApprovalUpdates";
import OvertimeApprovalDialog from "./OvertimeApprovalDialog";
import OvertimeRejection from "./OvertimeRejection";
import OvertimeRequestPreview from "./OverTimeRequestPreview";
import { styles } from "./OvertimeStyles";
import { useKeptState } from "../../hooks/useKeptState.js";

const statusLabels = {
  ReturnedByProjectManager: "Returned by Project Manager",
  ApprovedByManager: "Approved by Manager",
  Approved: "Approved by Project Manager",
};

const defaultFilters = {
  projectId: "",
  status: "",
  email: "",
  oldestFirst: true,
};

function hasCompensation(request) {
  return request.compensationType === "Paid" || request.compensationType === "TimeOff";
}

function canReview(request) {
  return (
    request.status === "ReturnedByProjectManager" &&
    request.overtimeType === "Project"
  );
}

export default function OvertimeFollowUp() {
  const { user } = useAuth();
  const [selectedIds, setSelectedIds] = useKeptState('overtime.followUp.selectedIds', []);
  const [decisions, setDecisions] = useKeptState('overtime.followUp.decisions', {});
  const [bulkAction, setBulkAction] = useKeptState('overtime.followUp.bulkAction', "");
  const [returnTargets, setReturnTargets] = useState([]);
  const [viewedRequest, setViewedRequest] = useState(null);
  const [confirmation, setConfirmation] = useState({
    open: false,
    busy: false,
    error: "",
  });
  const reviewInProgress = useRef(false);
  function clearSelection() {
    setSelectedIds([]);
    setBulkAction("");
    setDecisions({});
  }

  const count = useOutletContext()?.followUp ?? 0;
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [cursor, setCursor] = useState(null);
  const [notificationId, setNotificationId] = useState(null);
  const search = useRef(null);
  const { requests: filteredRequests, projects, loading, error, filters, changeFilters, pagination,
    refreshRequests } = useOvertimePage("/manager/follow-up", { ...defaultFilters, month: jordanMonth() }, clearSelection);

  const paused = Boolean(viewedRequest || returnTargets.length || confirmation.open ||
    selectedIds.length || Object.keys(decisions).length);
  useEffect(() => () => search.current?.abort(), []);

  async function showNotification() {
    const controller = new AbortController();
    search.current = controller;
    setSearching(true);
    setSearchError("");
    try {
      const result = await findFollowUp({
        count, cursor, month: jordanMonth(), pageSize: pagination.pageSize,
        readIds: seenApprovalIds(user.id, "followUpSeen"),
        cutoff: lastApprovalSeen(user.id, "followUpSeen"),
        get: params => api("/manager/follow-up?" + new URLSearchParams(params), "GET", undefined, controller.signal),
      });
      if (controller.signal.aborted) return;
      setCursor(result.cursor ?? null);
      if (result.status) {
        setNotificationId(result.id);
        changeFilters({ ...defaultFilters, status: result.status, month: result.month }, result.page);
      } else if (!result.cursor) {
        setSearchError("No matching notification found. Refreshing the list.");
        refreshRequests();
      }
    } catch (failure) {
      if (!controller.signal.aborted) setSearchError(failure.message);
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }

  const newApprovals = useApprovalUpdates(
    user.id, "followUpSeen", filteredRequests,
    paused,
    refreshRequests,
  );

  const eligible = filteredRequests.filter(canReview);
  const selected = eligible.filter((request) =>
    selectedIds.includes(request.id),
  );
  const canReapproveSelected = selected.every(hasCompensation);
  const selectedDecisions = [];

  for (const request of selected) {
    const decision = decisions[request.id];
    if (!decision) continue;
    if (decision.action === "Return") {
      selectedDecisions.push(decision);
    } else if (hasCompensation(request)) {
      selectedDecisions.push({ ...decision, action: request.compensationType });
    }
  }

  let returnMinutes = 0;
  for (const request of returnTargets) {
    returnMinutes += request.totalMinutes;
  }

  function saveDecision(targets, action, returnReason = null) {
    setDecisions((previous) => {
      const next = { ...previous };
      for (const request of targets) {
        if (!action) {
          delete next[request.id];
        } else {
          next[request.id] = { requestId: request.id, action, returnReason };
        }
      }
      return next;
    });
  }

  function chooseDecision(targets, action) {
    if (action === "Return") {
      setReturnTargets(targets);
      return;
    }
    saveDecision(targets, action);
    // a completed decision is selected for submission, as in Employees Overtime
    if (action) for (const request of targets) toggleRequest(request.id, true);
  }

  function toggleRequest(id, checked) {
    setSelectedIds((previous) =>
      checked
        ? previous.includes(id) ? previous : [...previous, id]
        : previous.filter((item) => item !== id),
    );
  }

  async function submitDecisions() {
    if (reviewInProgress.current || !selectedDecisions.length) return;
    reviewInProgress.current = true;
    setConfirmation({ open: true, busy: true, error: "" });
    try {
      await api("/manager/review?followUp=true", "POST", {
        decisions: selectedDecisions,
      });
      clearSelection();
      setConfirmation({ open: false, busy: false, error: "" });
      refreshRequests();
    } catch (error) {
      setConfirmation({ open: true, busy: false, error: error.message });
    } finally {
      reviewInProgress.current = false;
    }
  }

  return (
    <div className="w-full">
      <div className="rounded-(--radius) border border-(--border) bg-(--surface) p-6 ot-card">
        <h2 className="m-0! text-[26px]! font-semibold">Overtime Follow-up</h2>
        <MonthNavigation month={filters.month} onChange={(month) => changeFilters({ month })} />
        <p className={styles.mutedText}>
          Review returned requests and track pending and final project approvals for your team.
        </p>
        {count > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <span>Notifications include returned requests and unread approvals across all months and pages.</span>
            <button type="button" className={styles.viewButton} onClick={showNotification}
              disabled={loading || searching || paused}>
              {searching ? "Finding update…" : cursor ? "Continue searching" : "View notification"}
            </button>
            {searchError && <span role="alert" className={styles.fieldError}>{searchError}</span>}
          </div>
        )}
        {newApprovals > 0 && (
          <p role="status" className="text-(color:--success)">
            {newApprovals} new project {newApprovals === 1 ? "approval" : "approvals"} since your last visit.
          </p>
        )}

        <fieldset disabled={searching} className="min-w-0">
        <div className="mt-6 flex flex-wrap items-end gap-3">
          <div className={`${styles.filterField} min-w-[150px] flex-1`}>
            <label className={styles.fieldLabel} htmlFor="project">
              Project
            </label>
            <select
              id="project"
              className={styles.filterControl}
              value={filters.projectId}
              onChange={(event) =>
                changeFilters({ projectId: event.target.value })
              }
            >
              <option value="">All projects</option>
              {projects.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className={`${styles.filterField} min-w-[240px] flex-1`}>
            <label className={styles.fieldLabel} htmlFor="status">
              Status
            </label>
            <select
              id="status"
              className={styles.filterControl}
              value={filters.status}
              onChange={(event) =>
                changeFilters({ status: event.target.value })
              }
            >
              <option value="">All statuses</option>
              {Object.entries(statusLabels).map(([status, label]) => (
                <option key={status} value={status}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={`${styles.filterField} min-w-[180px] flex-1`}>
            <label className={styles.fieldLabel} htmlFor="employeeEmail">
              Employee Email
            </label>
            <input
              id="employeeEmail"
              type="search"
              placeholder="Search by email"
              className={styles.filterControl}
              value={filters.email}
              onChange={(event) => changeFilters({ email: event.target.value })}
            />
          </div>
          <button
            type="button"
            className={`${styles.managerActionButton} border border-(--border) bg-(--surface)`}
            onClick={() => changeFilters(defaultFilters)}
          >
            Clear Filters
          </button>
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className={`${styles.filterField} min-w-[180px]`}>
            <label htmlFor="bulkAction" className={styles.fieldLabel}>
              Bulk decision
            </label>
            <select
              id="bulkAction"
              className={styles.filterControl}
              disabled={!selected.length || confirmation.busy}
              value={bulkAction}
              onChange={(event) => setBulkAction(event.target.value)}
            >
              <option value="">Select action</option>
              <option value="Reapprove" disabled={!canReapproveSelected}>
                Approve again with existing compensation
              </option>
              <option value="Return">Return to Employee</option>
            </select>
          </div>
          <button
            type="button"
            className={`${styles.managerActionButton} border border-(--border) bg-(--surface)`}
            disabled={
              !selected.length || !bulkAction || confirmation.busy ||
              (bulkAction === "Reapprove" && !canReapproveSelected)
            }
            onClick={() => chooseDecision(selected, bulkAction)}
          >
            Apply to selected
          </button>
          <button
            type="button"
            className={`${styles.managerActionButton} bg-(--success) text-white`}
            disabled={!selectedDecisions.length || confirmation.busy}
            onClick={() =>
              setConfirmation({ open: true, busy: false, error: "" })
            }
          >
            Submit Decisions ({selectedDecisions.length})
          </button>
        </div>

        <p className={styles.mutedText}>Select all applies only to returned requests on this page. Changing pages or filters clears drafts.</p>
        <div className="mt-5 w-full overflow-x-auto rounded-(--radius-sm) border border-(--border)">
          <table className="w-full min-w-[900px] border-collapse">
            <thead>
              <tr>
                <th className={styles.tableHeader}>
                  <input
                    type="checkbox"
                    aria-label="Select all returned requests on this page"
                    className={styles.tableCheckbox}
                    disabled={!eligible.length}
                    checked={
                      eligible.length > 0 && selected.length === eligible.length
                    }
                    onChange={(event) =>
                      setSelectedIds(
                        event.target.checked
                          ? eligible.map((request) => request.id)
                          : [],
                      )
                    }
                  />
                </th>
                <th className={styles.tableHeader}>Employee</th>
                <th className={styles.tableHeader}>Project</th>
                <th
                  className={styles.tableHeader}
                  aria-sort={filters.oldestFirst ? "ascending" : "descending"}
                >
                  <button
                    type="button"
                    className="cursor-pointer"
                    title={
                      filters.oldestFirst
                        ? "Sort newest first"
                        : "Sort oldest first"
                    }
                    onClick={() =>
                      changeFilters({ oldestFirst: !filters.oldestFirst })
                    }
                  >
                    Submitted At{" "}
                    <span aria-hidden="true">
                      {filters.oldestFirst ? "↑" : "↓"}
                    </span>
                  </button>
                </th>
                <th className={styles.tableHeader}>Hours</th>
                <th className={styles.tableHeader}>Status</th>
                <th className={styles.tableHeader}>Compensation</th>
                <th className={styles.tableHeader}>Decision</th>
                <th className={styles.tableHeader}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredRequests.map((request) => (
                <tr key={request.id} className="hover:bg-(--bg)">
                  <td className={styles.tableCell}>
                    <input
                      type="checkbox"
                      className={styles.tableCheckbox}
                      aria-label={`Select ${request.employeeName}'s request`}
                      disabled={!canReview(request)}
                      checked={canReview(request) && selectedIds.includes(request.id)}
                      onChange={(event) =>
                        toggleRequest(request.id, event.target.checked)
                      }
                    />
                  </td>
                  <td className={styles.tableCell}>
                    <div className="font-semibold">{request.employeeName}</div>
                    <div className={styles.mutedText}>
                      {request.employeeEmail}
                    </div>
                  </td>
                  <td className={styles.tableCell}>
                    {request.projectName ?? "—"}
                  </td>
                  <td className={styles.tableCell}>
                    {request.submittedAt?.slice(0, 10) ?? "—"}
                  </td>
                  <td className={styles.tableCell}>
                    {(request.totalMinutes / 60).toFixed(2)}
                  </td>
                  <td className={styles.tableCell}>
                    <span
                      className={`rounded-full px-3 py-1 text-[12px] font-semibold ${
                        canReview(request)
                          ? "bg-[#f7e9eb] text-[#a3404a]"
                          : "bg-(--bg)"
                      }`}
                    >
                      {statusLabels[request.status]}
                    </span>
                    {request.id === notificationId && (
                      <strong className="ml-2 text-xs text-(color:--primary)">Notification</strong>
                    )}
                    {request.isLegacy && (
                      <div className={styles.mutedText}>Legacy · Approval history unavailable</div>
                    )}
                    {request.status !== "ReturnedByProjectManager" && request.rejectionReason && (
                      <div className="mt-2 max-w-[260px] whitespace-normal text-[13px] [overflow-wrap:anywhere]">
                        {request.rejectionReason}
                      </div>
                    )}
                  </td>
                  <td className={styles.tableCell}>
                    {request.compensationType === "TimeOff"
                      ? "Time Off"
                      : (request.compensationType ?? "—")}
                  </td>
                  <td className={styles.tableCell}>
                    <select
                      className={styles.filterControl}
                      aria-label={`Decision for ${request.employeeName}`}
                      disabled={!canReview(request)}
                      value={
                        canReview(request) ? (decisions[request.id]?.action ?? "") : ""
                      }
                      onChange={(event) => chooseDecision([request], event.target.value)}
                    >
                      <option value="">
                        {canReview(request) ? "Select action" : "—"}
                      </option>
                      <option value="Reapprove" disabled={!hasCompensation(request)}>
                        Approve again
                      </option>
                      <option value="Return">Return to Employee</option>
                    </select>
                  </td>
                  <td className={styles.tableCell}>
                    <button
                      type="button"
                      className={styles.viewButton}
                      onClick={() => setViewedRequest(request)}
                    >
                      View Request
                    </button>
                  </td>
                </tr>
              ))}
              {!filteredRequests.length && (
                <tr>
                  <td
                    colSpan={9}
                    className="py-8 text-center text-[14px] text-(color:--text-muted)"
                  >
                    {error ? (
                      <>
                        <span role="alert" className={styles.fieldError}>
                          {error}
                        </span>
                        <button
                          type="button"
                          className={`ml-3 ${styles.viewButton}`}
                          onClick={refreshRequests}
                        >
                          Retry
                        </button>
                      </>
                    ) : (
                      <span role="status">
                        {loading
                          ? "Loading overtime requests…"
                          : filters.email || filters.status || filters.projectId
                            ? "No requests match your filters."
                            : "No overtime requests to follow up on."}
                      </span>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <OvertimePagination {...pagination} />
        </fieldset>

        {viewedRequest && (
          <OvertimeRequestPreview
            historyPath={`/manager/requests/${viewedRequest.id}/history`}
            request={viewedRequest}
            onClose={() => setViewedRequest(null)}
          />
        )}
        {returnTargets.length > 0 && (
          <OvertimeRejection
            isReturn
            returnToEmployee
            selectedCount={returnTargets.length}
            totalMinutes={returnMinutes}
            onClose={() => setReturnTargets([])}
            onConfirm={(reason) => {
              saveDecision(returnTargets, "Return", reason);
              for (const request of returnTargets) toggleRequest(request.id, true);
              setReturnTargets([]);
            }}
          />
        )}
        {confirmation.open && (
          <OvertimeApprovalDialog
            decisions={selectedDecisions}
            busy={confirmation.busy}
            error={confirmation.error}
            onClose={() =>
              setConfirmation({ open: false, busy: false, error: "" })
            }
            onConfirm={submitDecisions}
          />
        )}
      </div>
    </div>
  );
}
