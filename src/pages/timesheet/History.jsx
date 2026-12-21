import { useEffect, useState } from "react";
import { api } from "./timesheetApi";
import { timeLabel, statusClass } from "./helpers";
import { useKeptState } from "../../hooks/useKeptState.js";

export default function History({ onClose }) {
  const [from, setFrom] = useKeptState('timesheet.history.from', "");
  const [to, setTo] = useKeptState('timesheet.history.to', "");

  const [weeks, setWeeks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useKeptState('timesheet.history.query', { from: "", to: "" });

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (query.from) params.set("fromDate", query.from);
    if (query.to) params.set("toDate", query.to);

    api(`/history?${params}`)
      .then((data) => {
        if (!cancelled) setWeeks(data);
      })
      .catch((error) => {
        if (!cancelled) setError(error.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });


    return () => {
      cancelled = true;
    };
  }, [query]);
  
  function filter(error) {
    error.preventDefault();
    if (from && to && from > to) {
      setError("From date cannot be after To date.");
      return;
    }
    setLoading(true);
    setError("");
    setQuery({ from, to });
  }
  const records = weeks
    .flatMap((week) =>
      week.days.map((day) => ({
        ...day,
        status: week.status === "Draft" ? "Saved" : week.status,
      })),
    )
    .sort((a, b) => b.workDate.localeCompare(a.workDate));
  return (
    <div className="ts-overlay" onClick={onClose}>
      <section
        className="ts-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Timesheet history"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row">
          <h2>History</h2>
          <span className="spacer" />
          <button
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            autoFocus
          >
            Close
          </button>
        </div>
        <form className="ts-history-filter" onSubmit={filter}>
          <label className="field">
            From
            <input
              className="input"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className="field">
            To
            <input
              className="input"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <button className="btn btn-sm" disabled={loading}>
            Filter
          </button>
        </form>
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
        {loading && <p>Loading history…</p>}
        {!loading && !error && records.length === 0 && (
          <p className="muted-text">No records found.</p>
        )}
        {!loading &&
          !error &&
          records.map((day) => (
            <article className="card ts-history-card" key={day.id}>
              <div className="row">
                <strong>
                  {new Date(`${day.workDate}T12:00:00`).toLocaleDateString(
                    "en-GB",
                    {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    },
                  )}
                </strong>
                <span className="spacer" />
                <span className={statusClass(day.status)}>{day.status}</span>
              </div>
              {day.tasks.map((task) => (
                <div className="row" key={task.id}>
                  <span>{task.projectName}</span>
                  <span className="spacer" />
                  {timeLabel(task.minutes)}
                </div>
              ))}
              <div className="row ts-history-total">
                <strong>Total</strong>
                <span className="spacer" />
                <strong>{timeLabel(day.totalMinutes)}</strong>
              </div>
            </article>
          ))}
      </section>
    </div>
  );
}
