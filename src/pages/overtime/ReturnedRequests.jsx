import OvertimePagination, { MonthNavigation } from "./OvertimePagination";
import { useOvertimePage, jordanMonth } from "./useOvertimePage";
import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import DailyOvertimeEntry from "./DailyOvertimeEntry";
import { useApprovalUpdates } from "./useApprovalUpdates";
import OvertimeRequestPreview from "./OverTimeRequestPreview";
import { styles } from "./OvertimeStyles";

const defaultFilters = { projectId: "", status: "", overtimeType: "", oldestFirst: false };

const employeeStatus = {
  ReturnedByManager: "Returned",
  Submitted: "Submitted",
  ApprovedByManager: "Submitted",
  ReturnedByProjectManager: "Submitted",
  Approved: "Approved",
};

export default function MySubmissions() {
  const { user } = useAuth();
  return <EmployeeSubmissions key={user.id} employeeId={user.id} />;
}

function EmployeeSubmissions({ employeeId }) {
  const [viewedRequest, setViewedRequest] = useState(null);
  const [editingRequest, setEditingRequest] = useState(null);
  const [message, setMessage] = useState("");
  const { requests, projects, loading, error, filters, changeFilters, pagination, refreshRequests } =
    useOvertimePage("/requests/returned", { ...defaultFilters, month: jordanMonth() });

  const newApprovals = useApprovalUpdates(
    employeeId, "submissionsSeen", requests, Boolean(editingRequest || viewedRequest), refreshRequests,
  );

  if (editingRequest) {
    return (
      <DailyOvertimeEntry
        request={editingRequest}
        onCancel={() => setEditingRequest(null)}
        onResubmitted={(successMessage) => {
          setMessage(successMessage);
          setEditingRequest(null);
          refreshRequests();
        }}
      />
    );
  }

  return (
    <div className="w-full rounded-(--radius) border border-(--border) bg-(--surface) p-6 [box-shadow:var(--shadow)]">
      <h2 className="m-0! text-[26px]! font-semibold">My Submissions</h2>
      <MonthNavigation month={filters.month} onChange={(month) => changeFilters({ month })} />
      <p className={styles.mutedText}>
        Returned and submitted requests stay visible in every month. Approved requests use the work month.
      </p>
      {newApprovals > 0 && (
        <p role="status" className="text-(color:--success)">
          {newApprovals} new {newApprovals === 1 ? "approval" : "approvals"} since your last visit.
        </p>
      )}
      {message && (
        <p role="status" className="text-(color:--success)">
          {message}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className={`${styles.filterField} flex-1 min-w-[150px]`}>
          <label htmlFor="project" className={styles.fieldLabel}>Project</label>
          <select
            id="project"
            className={styles.filterControl}
            value={filters.projectId}
            onChange={(event) => changeFilters({ projectId: event.target.value })}
          >
            <option value="">All projects</option>
            {projects.map(({ id, name }) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
        </div>
        <div className={`${styles.filterField} flex-1 min-w-[150px]`}>
          <label htmlFor="status" className={styles.fieldLabel}>Status</label>
          <select
            id="status"
            className={styles.filterControl}
            value={filters.status}
            onChange={(event) => changeFilters({ status: event.target.value })}
          >
            <option value="">All Statuses</option>
            <option value="ReturnedByManager">Returned</option>
            <option value="Submitted">Submitted</option>
            <option value="Approved">Approved</option>
          </select>
        </div>
        <div className={`${styles.filterField} flex-1 min-w-[150px]`}>
          <label htmlFor="type" className={styles.fieldLabel}>Overtime Type</label>
          <select
            id="type"
            className={styles.filterControl}
            value={filters.overtimeType}
            onChange={(event) => changeFilters({ overtimeType: event.target.value })}
          >
            <option value="">All</option>
            <option value="Normal">Normal</option>
            <option value="Project">Project</option>
          </select>
        </div>
        <button
          type="button"
          className={`${styles.managerActionButton} border border-(--border) bg-(--surface) text-(color:--text)`}
          onClick={() => changeFilters(defaultFilters)}
        >
          Clear filters
        </button>
      </div>

      <div className="mt-6 w-full overflow-x-auto rounded-(--radius-sm) border border-(--border)">
        <table className="w-full min-w-[900px] border-collapse">
          <thead>
            <tr>
              <th className={styles.tableHeader}>Overtime Type</th>
              <th className={styles.tableHeader}>Project</th>
              <th className={styles.tableHeader}>Start Date and Time</th>
              <th className={styles.tableHeader}>End Date and Time</th>
              <th
                className={styles.tableHeader}
                aria-sort={filters.status ? (filters.oldestFirst ? "ascending" : "descending") : "other"}
              >
                <button
                  type="button"
                  className="inline-flex items-center gap-1 cursor-pointer"
                  title={filters.oldestFirst ? "Sort newest first within each status" : "Sort oldest first within each status"}
                  onClick={() => changeFilters({ oldestFirst: !filters.oldestFirst })}
                >
                  Submitted At
                  <span aria-hidden="true" className="text-xs">
                    {filters.oldestFirst ? "\u2191" : "\u2193"}
                  </span>
                </button>
              </th>
              <th className={styles.tableHeader}>Total Hours</th>
              <th className={styles.tableHeader}>Status</th>
              <th className={styles.tableHeader}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {requests.map((request) => (
              <tr key={request.id} className="hover:bg-(--bg)">
                <td className={styles.tableCell}>{request.overtimeType}</td>
                <td className={styles.tableCell}>{request.projectName ?? "—"}</td>
                <td className={styles.tableCell}>{request.startDateTime.slice(0, 16).replace("T", " ")}</td>
                <td className={styles.tableCell}>{request.endDateTime.slice(0, 16).replace("T", " ")}</td>
                <td className={styles.tableCell}>{request.submittedAt.slice(0, 16).replace("T", " ")}</td>
                <td className={styles.tableCell}>{(request.totalMinutes / 60).toFixed(2)}</td>
                <td className={styles.tableCell}>
                  {request.status === "ReturnedByManager" ? (
                    <span className="rounded-full bg-[#fcebec] px-3 py-1 text-[12px] font-medium text-(color:--danger)">
                      Returned
                    </span>
                  ) : request.status === "Approved" ? (
                    <span className="rounded-full bg-(--success)/10 px-3 py-1 text-[12px] font-medium text-(color:--success)">
                      Approved
                    </span>
                  ) : (
                    <span className="rounded-full bg-(--primary-soft) px-3 py-1 text-[12px] font-medium text-(color:--primary)">
                      {employeeStatus[request.status]}
                    </span>
                  )}
                </td>
                <td className={styles.tableCell}>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={styles.viewButton}
                      onClick={() => setViewedRequest(request)}
                    >
                      View Request
                    </button>
                    {request.status === "ReturnedByManager" && (
                      <button
                        type="button"
                        className={`${styles.managerActionButton} bg-(--primary) text-white`}
                        onClick={() => {
                          setMessage("");
                          setEditingRequest(request);
                        }}
                      >
                        Edit Request
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!requests.length && (
              <tr>
                <td
                  colSpan={8}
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
                        ? "Loading submissions…"
                        : "No submissions match your filters."}
                    </span>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <OvertimePagination {...pagination} />

      {viewedRequest && (
        <OvertimeRequestPreview
          historyPath={`/requests/${viewedRequest.id}/history`}
          request={viewedRequest}
          onClose={() => setViewedRequest(null)}
        />
      )}
    </div>
  );
}
