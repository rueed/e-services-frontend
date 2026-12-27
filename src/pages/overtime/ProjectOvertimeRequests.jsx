import { MonthNavigation } from "./MonthNavigation";
import { useOvertimePage } from "./useOvertimePage";
import { useRef, useState } from "react";
import { api } from "./OvertimeApi";
import OvertimeApprovalDialog from "./OvertimeApprovalDialog";
import OvertimeRejection from "./OvertimeRejection";
import OvertimeRequestPreview from "./OverTimeRequestPreview";
import { styles } from "./OvertimeStyles";
import { useKeptState } from "../../hooks/useKeptState.js";

const statusLabels = {
  ApprovedByManager: "Approved by Manager",
  ReturnedByManager: "Returned by Manager",

  ReturnedByProjectManager: "Returned by Project Manager",
  Submitted: "Waiting for Manager Approval",
};
const statusPriority = Object.keys(statusLabels); // Object also contain .values() / .entries() [key value pair]

function getStatusStyle(status) {
  if (status === "Submitted") return "bg-[#dbe6f5] text-[#0b3a78]";
  if (status === "ApprovedByManager")
    return "bg-(--success) text-white";
  return "bg-[#f7e9eb] text-[#a3404a]";
}

export default function ProjectOvertimeRequests() {
  //- review: manages the approval process.
  const [review, setReview] = useKeptState('overtime.pmRequests.review', {
    selectedIds: [],
    requestDecisions: {}, // sorts the decision made for each request
    busy: false, // whether the decisions are beign submitted or not
    submissionError: "",
  }, (kept) => ({ ...kept, busy: false, submissionError: "" }));
  // - dialogs: manages the pop-up windows.
  const [dialogs, setDialogs] = useState({
    viewedRequest: null,
    returnTargets: [], // stores the request that will be returned ( therefor it needs rejection reason )
    confirmOpen: false,
  });
  const reviewInProgress = useRef(false);
  const { selectedIds, requestDecisions, busy, submissionError } = review;
  const { viewedRequest, returnTargets, confirmOpen } = dialogs;

  function clearSelection() {
    setReview((previous) => ({ ...previous, selectedIds: [], requestDecisions: {}, submissionError: "" }));
  }

  const defaults = { projectId: "", status: "", email: "", oldestFirst: true };
  const { requests: filteredRequests, projects, loading, error, filters, changeFilters,
    refreshRequests } = useOvertimePage("/project-manager/requests", defaults, clearSelection,
      Boolean(viewedRequest || returnTargets.length || confirmOpen || busy ||
        selectedIds.length || Object.keys(requestDecisions).length));
  const { projectId, status, email, oldestFirst } = filters;

  const eligibleRequests = filteredRequests.filter(
    (request) => request.status === "ApprovedByManager",
  );
  const selectedRequests = eligibleRequests.filter((request) =>
    selectedIds.includes(request.id),
  );
  const allSelected =
    eligibleRequests.length > 0 &&
    selectedRequests.length === eligibleRequests.length;

  const selectedDecisions = [];

  for (const request of selectedRequests) {
    const decision = requestDecisions[request.id];
    if (decision) selectedDecisions.push(decision);
  }

  let returnMinutes = 0;
  for (const request of returnTargets) {
    returnMinutes += request.totalMinutes;
  }

  function saveDecision(targetRequests, selectedAction, returnReason = null) {
    setReview((previousReview) => {
      const updatedDecisions = { ...previousReview.requestDecisions };

      for (const request of targetRequests) {
        if (selectedAction === "") {
          delete updatedDecisions[request.id];
        } else {
          updatedDecisions[request.id] = {
            requestId: request.id,
            action: selectedAction,
            returnReason,
            expectedReviewedAt: request.reviewedAt ?? null,
          };
        }
      }

      return {
        ...previousReview,
        requestDecisions: updatedDecisions,
      };
    });
  }
  //actions : approved , return ..
  function chooseDecision(targets, action) {
    if (action === "Return") {
      setDialogs((previousReturnTargets) => ({
        ...previousReturnTargets,
        returnTargets: targets,
      }));
      return;
    }
    saveDecision(targets, action);
  }

  async function submitDecisions() {
    if (reviewInProgress.current || !selectedDecisions.length) return;
    reviewInProgress.current = true;
    setReview((previous) => ({ ...previous, busy: true, submissionError: "" }));
    try {
      await api("/project-manager/review", "POST", {
        decisions: selectedDecisions,
      });
      setReview({ selectedIds: [], requestDecisions: {}, busy: false, submissionError: "" });
      setDialogs((previous) => ({ ...previous, confirmOpen: false }));
    } catch (error) {
      setReview((previous) => ({
        ...previous,
        busy: false,
        submissionError: error.message,
      }));
    } finally {
      reviewInProgress.current = false;
    }
  }

  function handleSelectRequest(id, checked) {
    setReview((previous) => ({
      ...previous,
      selectedIds: checked
        ? [...previous.selectedIds, id]
        : previous.selectedIds.filter((item) => item !== id),
    }));
  }

  function handleSelectAll(checked) {
    const ids = checked ? eligibleRequests.map((request) => request.id) : [];
    setReview((previous) => ({ ...previous, selectedIds: ids }));
  }

  return (
    <div className="w-full">
      <div className="rounded-(--radius) border border-(--border) bg-(--surface) p-6 ot-card">
        <h2 className="m-0! text-[26px]! font-semibold">
          Project Overtime Requests
        </h2>
        <MonthNavigation month={filters.month} onChange={(month) => changeFilters({ month })} />
        <p className={styles.mutedText}>
          View ongoing overtime requests for projects you created.
        </p>

        <div className="mt-6 flex flex-wrap items-end gap-3">
          <div className={`${styles.filterField} min-w-[150px] flex-1`}>
            <label htmlFor="project" className={styles.fieldLabel}>
              Project
            </label>

            <select
              id="project"
              className={styles.filterControl}
              value={projectId}
              onChange={
                (event) =>
                  changeFilters({ projectId: event.target.value }) // will call the setfilters and setreview functions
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
            <label htmlFor="status" className={styles.fieldLabel}>
              Status
            </label>
            <select
              id="status"
              className={styles.filterControl}
              value={status}
              onChange={(event) =>
                changeFilters({ status: event.target.value })
              }
            >
              <option value="">All statuses</option>
              {statusPriority.map((statusKey) => (
                <option key={statusKey} value={statusKey}>
                  {statusLabels[statusKey]}
                </option>
              ))}
            </select>
          </div>
          <div className={`${styles.filterField} min-w-[180px] flex-1`}>
            <label htmlFor="employeeEmail" className={styles.fieldLabel}>
              Employee Email
            </label>
            <input
              id="employeeEmail"
              type="search"
              placeholder="Search by email"
              className={styles.filterControl}
              value={email}
              onChange={(event) =>
                changeFilters({ email: event.target.value })
              }
            />
          </div>
          <button
            type="button"
            className={`${styles.managerActionButton} border border-(--border) bg-(--surface) text-(color:--text)`}
            onClick={() => changeFilters(defaults)}
          >
            Clear Filters
          </button>
        </div>

        {!loading && !error && (
          <div className="mt-5 mb-3 flex flex-wrap items-center gap-3">
            <span
              role="status"
              className={`mr-auto text-[14px] ${styles.mutedText}`}
            >
              {filteredRequests.length} matching{" "}
              {filteredRequests.length === 1 ? "request" : "requests"}
              {" · "}
              {selectedRequests.length} selected
            </span>
            {/*-----------------------------*/}
            <button
              type="button"
              className={`${styles.managerActionButton} border border-(--border)`}
              disabled={!selectedRequests.length}
              onClick={() => chooseDecision(selectedRequests, "Approve")}
            >
              Approve Selected
            </button>
            {/*-----------------------------*/}
            <button
              type="button"
              className={`${styles.managerActionButton} border border-(--border)`}
              disabled={!selectedRequests.length}
              onClick={() => chooseDecision(selectedRequests, "Return")}
            >
              Return Selected
            </button>
            {/*-----------------------------*/}
            <button
              type="button"
              className={`${styles.managerActionButton} border border-(--border)`}
              disabled={!selectedDecisions.length}
              onClick={() => saveDecision(selectedRequests, "")}
            >
              Clear Selected Decisions
            </button>
            {/*-----------------------------*/}

            <button
              type="button"
              className={`${styles.managerActionButton} bg-(--success) text-white`}
              disabled={busy || !selectedDecisions.length}
              onClick={() => {
                setReview((previous) => ({ ...previous, submissionError: "" }));
                setDialogs((previous) => ({ ...previous, confirmOpen: true }));
              }}
            >
              Submit Decisions ({selectedDecisions.length})
            </button>
          </div>
        )}

        <p className={styles.mutedText}>Select all applies only to eligible requests in the filtered list. Changing the month or filters clears drafts.</p>
        <div className="w-full overflow-x-auto rounded-(--radius-sm) border border-(--border)">
          <table className="w-full min-w-[900px] border-collapse">
            <thead>
              <tr>
                <th className={styles.tableHeader}>
                  <input
                    type="checkbox"
                    className={styles.tableCheckbox}
                    aria-label="Select all eligible requests in the filtered list"
                    disabled={!eligibleRequests.length}
                    checked={allSelected}
                    onChange={(event) => handleSelectAll(event.target.checked)}
                  />
                </th>
                <th className={styles.tableHeader}>Employee</th>
                <th className={styles.tableHeader}>Project</th>
                <th
                  className={styles.tableHeader}
                  aria-sort={oldestFirst ? "ascending" : "descending"}
                >
                  <button
                    type="button"
                    className="cursor-pointer"
                    onClick={() =>
                      changeFilters({ oldestFirst: !oldestFirst })
                    }
                    title={
                      oldestFirst
                        ? "Sort newest first within each status"
                        : "Sort oldest first within each status"
                    }
                  >
                    Submitted At{" "}
                    <span aria-hidden="true">{oldestFirst ? "↑" : "↓"}</span>
                  </button>
                </th>
                <th className={styles.tableHeader}>Duration</th>
                <th className={styles.tableHeader}>Compensation</th>
                <th className={styles.tableHeader}>Status</th>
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
                      disabled={request.status !== "ApprovedByManager"}
                      checked={selectedIds.includes(request.id)}
                      onChange={(event) =>
                        handleSelectRequest(request.id, event.target.checked)
                      }
                    />
                  </td>
                  <td className={styles.tableCell}>
                    <div className="font-semibold">{request.employeeName}</div>
                    <div className={styles.mutedText}>
                      {typeof request.employeeEmail === "string"
                        ? request.employeeEmail
                        : "—"}
                    </div>
                  </td>
                  <td className={styles.tableCell}>{request.projectName}</td>
                  <td className={styles.tableCell}>
                    {typeof request.submittedAt === "string" &&
                    !Number.isNaN(Date.parse(request.submittedAt))
                      ? request.submittedAt.slice(0, 10)
                      : "Date unavailable"}
                  </td>
                  <td className={styles.tableCell}>
                    {(request.totalMinutes / 60).toFixed(2)} hours
                  </td>
                  <td className={styles.tableCell}>
                    {request.compensationType === "TimeOff"
                      ? "Time Off"
                      : (request.compensationType ?? "—")}
                  </td>
                  <td className={styles.tableCell}>
                    <span
                      className={`rounded-full px-3 py-1 text-[12px] font-semibold ${getStatusStyle(request.status)}`}
                    >
                      {statusLabels[request.status]}
                    </span>
                  </td>
                  <td className={styles.tableCell}>
                    <select
                      className={styles.filterControl}
                      disabled={request.status !== "ApprovedByManager"}
                      value={requestDecisions[request.id]?.action ?? ""}
                      onChange={(event) => {
                        const action = event.target.value;
                        if (action && !selectedIds.includes(request.id)) {
                          handleSelectRequest(request.id, true);
                        }
                        chooseDecision([request], action);
                      }}
                    >
                      <option value="">
                        {requestDecisions[request.id]
                          ? "Clear decision"
                          : "No decision"}
                      </option>
                      <option value="Approve">Approve</option>
                      <option value="Return">Return</option>
                    </select>
                  </td>
                  <td className={styles.tableCell}>
                    <button
                      type="button"
                      className={styles.viewButton}
                      onClick={() =>
                        setDialogs((previous) => ({
                          ...previous,
                          viewedRequest: request,
                        }))
                      }
                    >
                      View Request
                    </button>
                  </td>
                </tr>
              ))}
              {filteredRequests.length === 0 && (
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
                          Retry loading requests
                        </button>
                      </>
                    ) : (
                      <span role="status">
                        {loading
                          ? "Loading overtime requests…"
                          : email || status || projectId
                            ? "No requests match your filters."
                            : "No ongoing overtime requests found."}
                      </span>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {confirmOpen && (
          <OvertimeApprovalDialog
            projectReview
            decisions={selectedDecisions}
            busy={busy}
            error={submissionError}
            onClose={() =>
              setDialogs((previous) => ({ ...previous, confirmOpen: false }))
            }
            onConfirm={submitDecisions}
          />
        )}
        {viewedRequest && (
          <OvertimeRequestPreview
            historyPath={`/project-manager/requests/${viewedRequest.id}/history`}
            request={viewedRequest}
            onClose={() =>
              setDialogs((previous) => ({ ...previous, viewedRequest: null }))
            }
          />
        )}
        {returnTargets.length > 0 && (
          <OvertimeRejection
            isReturn
            selectedCount={returnTargets.length}
            totalMinutes={returnMinutes}
            onClose={() =>
              setDialogs((previous) => ({ ...previous, returnTargets: [] }))
            }
            onConfirm={(reason) => {
              saveDecision(returnTargets, "Return", reason);
              setDialogs((previous) => ({ ...previous, returnTargets: [] }));
            }}
          />
        )}
      </div>
    </div>
  );
}
