import OvertimePagination, { MonthNavigation } from "./OvertimePagination";
import { useOvertimePage, jordanMonth } from "./useOvertimePage";
import { useEffect, useState } from "react";
import Icon from "../../components/Icon";
import { api } from "./OvertimeApi";
import OvertimeRequestPreview from "./OverTimeRequestPreview";
import { styles } from "./OvertimeStyles";

function formatDate(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? value.slice(0, 10)
    : "Date unavailable";
}

export default function ProjectOvertimeHistory() {
  const [viewedRequest, setViewedRequest] = useState(null);
  const { requests: filteredRequests, projects, filters, changeFilters, pagination, loading, error } =
    useOvertimePage("/project-manager/history", {
      month: jordanMonth(), projectId: "", email: "", oldestFirst: true,
    });
  const { projectId, email, month, oldestFirst } = filters;
  const [totals, setTotals] = useState(null);
  const totalsQuery = new URLSearchParams({ month, projectId, email }).toString();
  const projectTotals = totals?.query === totalsQuery ? totals.items : [];
  const totalsError = totals?.query === totalsQuery ? totals.error : "";

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      api(`/project-manager/project-totals?${totalsQuery}`, "GET", undefined, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) setTotals({ query: totalsQuery, items });
        })
        .catch((error) => {
          if (!controller.signal.aborted) setTotals({ query: totalsQuery, items: [], error: error.message });
        });
    }, email ? 250 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [totalsQuery, email]);

  function projectLabel(id, name) {
    const sharedName = projectTotals.some(
      (project) => project.projectName === name && project.projectId !== id,
    );
    return sharedName ? `${name} (#${id})` : name;
  }

  return (
    <div className="w-full">
      <div className="rounded-(--radius) border border-(--border) bg-(--surface) p-6 [box-shadow:var(--shadow)]">
        <h2 className="m-0! text-[26px]! font-semibold">Overtime Approval History</h2>
        <MonthNavigation month={filters.month} onChange={(month) => changeFilters({ month })} />
        <p className={styles.mutedText}>
          Cards show hours worked in the selected month. Each row shows the full approved request.
        </p>

        {totalsError && (
          <p role="alert" className={styles.fieldError}>
            Could not load project overtime totals. {totalsError}
          </p>
        )}
        {projectTotals.length > 0 && (
          <section
            aria-label="Approved overtime by project"
            className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {projectTotals.map((project) => (
              <article
                key={project.projectId}
                className="min-w-0 rounded-(--radius) border border-(--border) bg-(--surface) p-4"
              >
                <div className="flex items-center gap-3">
                  <span className="shrink-0 rounded-(--radius-sm) bg-(--primary-soft) p-2 text-(color:--primary)">
                    <Icon name="building" size={20} />
                  </span>
                  <h3 className="m-0! text-[16px]! font-semibold [overflow-wrap:anywhere]">
                    {projectLabel(project.projectId, project.projectName)}
                  </h3>
                </div>
                <p className={`mt-4 mb-1 text-[13px] ${styles.mutedText}`}>
                  Approved overtime this month
                </p>
                <strong className="text-[22px] font-semibold text-(color:--text)">
                  {(project.totalMinutes / 60).toFixed(2)} hours
                </strong>
              </article>
            ))}
          </section>
        )}

        <div className="my-6 flex flex-wrap items-end gap-3">
          <div className={`${styles.filterField} min-w-[150px] flex-1`}>
            <label htmlFor="project" className={styles.fieldLabel}>Project</label>
            <select
              id="project"
              className={styles.filterControl}
              value={projectId}
              onChange={(event) => changeFilters({projectId: event.target.value})}
            >
              <option value="">All projects</option>
              {projects.map(({ id, name }) => (
                <option key={id} value={id}>{projectLabel(id, name)}</option>
              ))}
            </select>
          </div>
          <div className={`${styles.filterField} min-w-[180px] flex-1`}>
            <label htmlFor="employeeEmail" className={styles.fieldLabel}>Employee Email</label>
            <input
              id="employeeEmail"
              type="search"
              placeholder="Search by email"
              className={styles.filterControl}
              value={email}
              onChange={(event) => changeFilters({email: event.target.value})}
            />
          </div>
        </div>

        <div className="w-full overflow-x-auto rounded-(--radius-sm) border border-(--border)">
          <table className="w-full min-w-[900px] border-collapse">
            <thead>
              <tr>
                <th className={styles.tableHeader}>Employee</th>
                <th className={styles.tableHeader}>Project</th>
                <th className={styles.tableHeader}>Duration</th>
                <th className={styles.tableHeader}>Compensation</th>
                <th className={styles.tableHeader} aria-sort={oldestFirst ? "ascending" : "descending"}>
                  <button
                    type="button"
                    className="cursor-pointer"
                    onClick={() => changeFilters({oldestFirst: !oldestFirst})}
                    title={oldestFirst ? "Sort newest first" : "Sort oldest first"}
                  >
                    Submitted At <span aria-hidden="true">{oldestFirst ? "↑" : "↓"}</span>
                  </button>
                </th>
                <th className={styles.tableHeader}>Final Approval Date</th>
                <th className={styles.tableHeader}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredRequests.map((request) => (
                <tr key={request.id} className="hover:bg-(--bg)">
                  <td className={styles.tableCell}>
                    <div className="font-semibold">{request.employeeName}</div>
                    <div className={styles.mutedText}>{request.employeeEmail}</div>
                  </td>
                  <td className={styles.tableCell}>{projectLabel(request.projectId, request.projectName)}</td>
                  <td className={styles.tableCell}>{(request.totalMinutes / 60).toFixed(2)} hours</td>
                  <td className={styles.tableCell}>
                    {request.compensationType === "TimeOff" ? "Time Off" : request.compensationType ?? "—"}
                  </td>
                  <td className={styles.tableCell}>{formatDate(request.submittedAt)}</td>
                  <td className={styles.tableCell}>
                    {formatDate(request.reviewedAt)}
                    {request.isLegacy && (
                      <div className={styles.mutedText}>Legacy · Approval history unavailable</div>
                    )}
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
              {filteredRequests.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[14px] text-(color:--text-muted)">
                    {error ? (
                      <span role="alert" className={styles.fieldError}>{error}</span>
                    ) : (
                      <span role="status">
                        {loading ? "Loading overtime approval history…" : email || projectId
                          ? "No requests match your filters."
                          : "No approved project overtime requests found."}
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
            historyPath={`/project-manager/requests/${viewedRequest.id}/history`}
            request={viewedRequest}
            onClose={() => setViewedRequest(null)}
          />
        )}
      </div>
    </div>
  );
}
