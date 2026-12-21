import { useEffect, useState } from "react";
import { api } from "./timesheetApi";
import {
  weekDays,
  weekLabel,
  dayLabel,
  timeLabel,
  dayTotal,
  statusClass,
  statusLabel,
} from "./helpers";

export default function EmployeeWeek({ submission, employeeName, onBack }) {
  const [week, setWeek] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(0);

  const { employeeId, weekStartDate } = submission;
  const days = weekDays(weekStartDate);

  useEffect(() => {
    let cancelled = false;
    api(`/manager/week?employeeId=${employeeId}&weekStart=${weekStartDate}`)
      .then((data) => {
        if (!cancelled) setWeek(data);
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
  }, [employeeId, weekStartDate, refresh]);

  async function review(action) {
    if (
      week.status !== "Submitted" ||
      !window.confirm(
        `${action === "approve" ? "Approve" : "Reject"} this week?`,
      )
    )
      return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api(`/manager/${action}`, "POST", {
        employeeId,
        weekStart: weekStartDate,
      });
      setWeek((previous) => ({
        ...previous,
        status: action === "approve" ? "Approved" : "Rejected",
      }));
      setMessage(
        action === "approve"
          ? "Week approved."
          : "Week rejected and reopened for correction.",
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <div className="row ts-wrap ts-heading">
        <h1 className="page-title">
          {employeeName} · Week of {weekLabel(weekStartDate)}
        </h1>
        {/* conditional runderring */}
        {week && (
          <span className={statusClass(week.status)}>
            {statusLabel(week.status)}
          </span>
        )}
        <span className="spacer" />
        <button
          className="btn btn-secondary btn-sm"
          disabled={busy}
          onClick={onBack}
        >
          Back to list
        </button>
      </div>
      {loading && <p>Loading timesheet…</p>}
      {error && (
        <p className="error-text">
          {error}{" "}
          <button
            disabled={busy}
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setLoading(true);
              setError("");
              setRefresh((n) => n + 1);
            }}
          >
            Refresh
          </button>
        </p>
      )}
      {message && <p className="ts-success">{message}</p>}
      {!loading && week && (
        <>
          <p className="muted-text">
            Submitted{" "}
            {submission.submittedAt
              ? new Date(submission.submittedAt).toLocaleDateString("en-GB", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                })
              : "—"}{" "}
            · {timeLabel(week.totalMinutes)} of 40h
          </p>
          <div className="card ts-table-scroll">
            <table className="grid ts-week-table">
              <thead>
                <tr>
                  <th>Task</th>
                  {days.map((day) => (
                    <th key={day}>{dayLabel(day)}</th>
                  ))}
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {week.rows.map((row) => (
                  <tr key={row.projectId}>
                    <td>
                      <strong>{row.projectName}</strong>
                      <small className="muted-text ts-block">
                        Assigned by manager
                      </small>
                    </td>
                    {days.map((day) => {
                      const cell = row.cells.find((c) => c.workDate === day);
                      return (
                        <td key={day}>
                          {cell ? timeLabel(cell.minutes) : "—"}
                        </td>
                      );
                    })}
                    <td>
                      {timeLabel(
                        row.cells.reduce((sum, cell) => sum + cell.minutes, 0),
                      )}
                    </td>
                  </tr>
                ))}
                {week.rows.length === 0 && (
                  <tr>
                    <td colSpan="7">No entries.</td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td>Day total</td>
                  {days.map((day) => (
                    <td key={day}>{timeLabel(dayTotal(week.rows, day))}</td>
                  ))}
                  <td>{timeLabel(week.totalMinutes)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {week.status === "Submitted" && (
            <div className="row ts-wrap ts-summary">
              <span className="muted-text">
                Rejecting reopens all five days so the employee can correct
                them.
              </span>
              <span className="spacer" />
              <button
                className="btn btn-danger"
                disabled={busy}
                onClick={() => review("reject")}
              >
                Reject
              </button>
              <button
                className="btn"
                disabled={busy}
                onClick={() => review("approve")}
              >
                Approve
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
