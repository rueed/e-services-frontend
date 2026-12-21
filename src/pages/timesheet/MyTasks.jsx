import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Search,
  X,
} from "lucide-react";
import { api } from "./timesheetApi";
import {
  dateKey,
  sunday,
  addDays,
  weekDays,
  weekLabel,
  dayLabel,
  shortDate,
  timeLabel,
  dayTotal,
  statusClass,
  statusLabel,
} from "./helpers";
import { useKeptState } from "../../hooks/useKeptState.js";

function cellTime(cell, edits) {
  return (
    edits[cell.entryId] || {
      hours: Math.floor(cell.minutes / 60),
      minutes: cell.minutes % 60,
    }
  );
}

function validNumber(value, max) {
  const number = Number(value);
  return (
    value !== "" && Number.isInteger(number) && number >= 0 && number <= max
  );
}

function validTime(value) {
  return validNumber(value.hours, 24) && validNumber(value.minutes, 59);
}

function displayedMinutes(cell, edits) {
  const value = cellTime(cell, edits);
  return validTime(value)
    ? Number(value.hours) * 60 + Number(value.minutes)
    : 0;
}

export default function MyTasks({ onUnsavedChange }) {
  const today = dateKey(new Date());
  const firstDay = sunday(today);
  const [start, setStart] = useKeptState('timesheet.myTasks.start', firstDay);
  const [selectedDay, setSelectedDay] = useKeptState('timesheet.myTasks.selectedDay', 
    weekDays(firstDay).includes(today) ? today : firstDay,
  );
  const [week, setWeek] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [edits, setEdits] = useKeptState('timesheet.myTasks.edits', {});
  const [search, setSearch] = useKeptState('timesheet.myTasks.search', "");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  const [tasksLoading, setTasksLoading] = useState(true);
  const [tasksError, setTasksError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const saveController = useRef(null);
  const days = useMemo(() => weekDays(start), [start]);

  // Read the week whenever its start date changes. Ignore older responses.
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    api(`/week?weekStart=${start}`, "GET", undefined, controller.signal)
      .then((data) => {
        if (!cancelled) setWeek(data);
      })
      .catch((error) => {
        if (!cancelled) setError(error.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [start, refresh]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    api(`/my-tasks?workDate=${selectedDay}`, "GET", undefined, controller.signal)
      .then((data) => {
        if (!cancelled) setTasks(data);
      })
      .catch((e) => {
        if (!cancelled) setTasksError(e.message);
      })
      .finally(() => {
        if (!cancelled) setTasksLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selectedDay, refresh]);

  useEffect(
    () => () => {
      saveController.current?.abort();
    },
    [],
  );

  const rows = useMemo(() => week?.rows ?? [], [week]);
  const locked = !week || !["Draft", "Rejected"].includes(week.status);

  const hasEdits = Object.keys(edits).length > 0;

  useEffect(() => {
    if (saving === true) {
      onUnsavedChange("saving");
    } else {
      onUnsavedChange(hasEdits);
    }
  }, [hasEdits, saving, onUnsavedChange]);

  const displayRows = useMemo(() => {
    return rows.map((row) => ({
      ...row,
      cells: row.cells.map((cell) => ({
        ...cell,
        minutes: displayedMinutes(cell, edits),
      })),
    }));
  }, [rows, edits]);

  const dailyTotals = days.map((day) => ({
    day,
    minutes: dayTotal(displayRows, day),
  }));

  const total = dailyTotals.reduce((sum, { minutes }) => sum + minutes, 0);
  const invalidDays = dailyTotals.filter(({ minutes }) => minutes !== 480);
  const working = busy || saving || loading;
  const canSubmit =
    !locked && !working && !hasEdits && invalidDays.length === 0;
  const visibleTasks = tasks.filter((task) =>
    task.name.toLowerCase().includes(search.toLowerCase()),
  );

  function changeTime(cell, field, value) {
    setEdits((previous) => ({
      ...previous,
      [cell.entryId]: { ...cellTime(cell, previous), [field]: value },
    }));
    setMessage("");
    setError("");
    setSaveFailed(false);
  }

  function selectDay(day) {
    if (day === selectedDay) return;
    setSelectedDay(day);
    setTasksLoading(true);
    setTasks([]);
    setTasksError("");
  }

  function reloadWeek() {
    setLoading(true);
    setWeek(null);
    setError("");
    setTasksLoading(true);
    setTasks([]);
    setTasksError("");
    setRefresh((n) => n + 1);
  }

  function moveWeek(amount) {
    if (saving) return;
    if (hasEdits && !window.confirm("Discard unsaved changes?")) return;

    const next = addDays(start, amount * 7);
    setEdits({});
    setSaveFailed(false);
    setLoading(true);
    setWeek(null);
    setError("");
    setStart(next);
    selectDay(next);
    setMessage("");
  }
  async function runAction(action, success) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await action();
      setMessage(typeof result === "string" ? result : success);
      reloadWeek();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function addTask(task) {
    await runAction(
      () => api("/entries", "POST", { taskId: task.id, workDate: selectedDay }),
      "Task added.",
    );
  }
  async function removeTask(cell) {
    await runAction(async () => {
      await api(`/entries/${cell.entryId}`, "DELETE");
      setEdits((previous) => {
        const next = { ...previous };
        delete next[cell.entryId];
        return next;
      });
    }, "Task removed.");
  }
  // Save changed days automatically after the employee stops typing.

useEffect(() => {

  if (!hasEdits || locked || busy || saving || loading || saveFailed) {
    return;
  }

  // Collect all cells from all rows
  let allCells = [];

  for (const row of rows) {
    for (const cell of row.cells) {
      allCells.push(cell);
    }
  }

  // Find which Days have been edited
  let changes = [];

  for (const day of days) {
    let cells = [];
    let hasChanges = false;

    for (const cell of allCells) {
      if (cell.workDate === day) {
        cells.push(cell);

        if (edits[cell.entryId]) {
          hasChanges = true;
        }
      }
    }

    if (hasChanges) {
      changes.push({ day, cells });
    }
  }

  // wait 700 milliseconds before saving
  const timer = setTimeout(async () => {

    //  validate hours and minutes
    for (const change of changes) {
      for (const cell of change.cells) {
        if (!validTime(cellTime(cell, edits))) {
          setError("Enter whole hours (0–24) and minutes (0–59).");
          return;
        }
      }
    }

    //  Check that no day exceeds 8 hours
    for (const change of changes) {
      if (dayTotal(displayRows, change.day) > 480) {
        setError("A day cannot exceed 8 hours.");
        return;
      }
    }

    // start saving
    setSaving(true);
    setError("");
    const controller = new AbortController();
    saveController.current = controller;

    try {

      // Save each changed day
      for (const change of changes) {

        let entries = [];

        for (const cell of change.cells) {
          const time = cellTime(cell, edits);
          entries.push({
            entryId: cell.entryId,
            hours: Number(time.hours),
            minutes: Number(time.minutes)
          });
        }

        await api(
          "/day",
          "PUT",
          { workDate: change.day, entries },
          controller.signal,
        );
        if (controller.signal.aborted) return;

        // Update saved values on the screen
        setWeek((previous) => {

          let newRows = [];

          for (const row of previous.rows) {

            let newCells = [];

            for (const cell of row.cells) {

              let updatedCell = cell;

              for (const entry of entries) {
                if (entry.entryId === cell.entryId) {
                  updatedCell = {
                    ...cell,
                    minutes: entry.hours * 60 + entry.minutes
                  };
                }
              }

              newCells.push(updatedCell);
            }

            newRows.push({
              ...row,
              cells: newCells
            });
          }

          return {
            ...previous,
            rows: newRows
          };
        });

        // remove edits that were successfully saved
        setEdits((previous) => {

          let newEdits = { ...previous };

          for (const cell of change.cells) {
            if (newEdits[cell.entryId] === edits[cell.entryId]) {
              delete newEdits[cell.entryId];
            }
          }

          return newEdits;
        });
      }

      setMessage("Changes saved automatically.");

    } catch (e) {
      if (!controller.signal.aborted) {
        setError(e.message);
        setSaveFailed(true);
      }

    } finally {

      // finish saving
      if (!controller.signal.aborted) {
        setSaving(false);
      }
      if (saveController.current === controller) {
        saveController.current = null;
      }

    }

  }, 700);

  // cancel timer if dependencies change
  return () => clearTimeout(timer);

}, [edits, rows, days, displayRows, hasEdits, locked, busy, saving, loading, saveFailed, setEdits]);

  async function submitWeek() {
    if (!canSubmit) return;
    const question = "Submit this week for manager review? It will be locked.";
    if (!window.confirm(question)) return;
    await runAction(async () => {
      const result = await api("/submit", "POST", { weekStart: start });
      setWeek((previous) => ({
        ...previous,
        status: result.status,
        totalMinutes: result.totalMinutes,
      }));
      return "Week submitted for manager review.";
    }, "Week submitted.");
  }
  function timeInput(cell, row, day, field, max) {
    return (
      <input
        className="input"
        type="number"
        min="0"
        max={max}
        step="1"
        disabled={busy}
        value={cellTime(cell, edits)[field]}
        onChange={(e) => changeTime(cell, field, e.target.value)}
      />
    );
  }

  function summaryText() {
    if (locked) return "This week is locked.";
    if (invalidDays.length > 0) {
      const totals = invalidDays
        .map(({ day, minutes }) => `${dayLabel(day)} (${timeLabel(minutes)})`)
        .join(", ");
      return `Each working day must have exactly 8 hours. Check ${totals}.`;
    }
    if (saving) return "Saving changes…";
    if (hasEdits) return "Changes will save automatically when valid.";
    return "Ready to submit for manager review.";
  }

  return (
    <div className="ts-workspace">
      <aside className="card ts-assigned scrollable-list">
        <div className="ts-assigned-head">
          <h2>My assigned tasks</h2>
          <span className="ts-count">{visibleTasks.length}</span>
        </div>
        <p className="muted-text ts-assigned-hint">
          Pick a task to add it to <strong>{dayLabel(selectedDay)}</strong>.
          Click a day in the table to change the day.
        </p>
        <label className="ts-search">
          <Search size={15} aria-hidden="true" />
          <input
            className="input ts-full"
            placeholder="Search tasks"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {tasksLoading && <p>Loading tasks…</p>}
        {tasksError && (
          <p role="alert" className="error-text">
            {tasksError}
          </p>
        )}
        {!tasksLoading && !tasksError && visibleTasks.length === 0 && (
          <p className="muted-text">No matching assigned tasks.</p>
        )}

        {visibleTasks.length > 0 && (
          <div className="ts-task-list">
            {visibleTasks.map((task) => {
              const ended = task.isEnded || task.endDate < today;
              const unavailable =
                ended || task.startDate > selectedDay || task.endDate < selectedDay;

              //this return belongs to the callback function inside the map
              //its job to return one JSX element for each employee
              return (
                <div className="ts-task-line" key={task.id}>
                  {/* displaying the name of the task  */}
                  <div className="ts-task-details">
                    <strong>{task.name}</strong>
                    {/* display the start-end date of each task we loaded */}
                    <small className="muted-text">
                      <time dateTime={task.startDate}>
                        {shortDate(task.startDate)} {task.startDate.slice(0, 4)}
                      </time>
                      {" – "}
                      <time dateTime={task.endDate}>
                        {shortDate(task.endDate)} {task.endDate.slice(0, 4)}
                      </time>
                    </small>
                    {/* ----- */}
                  </div>
                  {/* -------------- */}

                  <button
                    className={`btn btn-sm ts-add-button ${task.isAdded || unavailable ? "btn-secondary" : ""}`}
                    disabled={
                      locked ||
                      working ||
                      tasksLoading ||
                      task.isAdded ||
                      unavailable
                    }
                    title={
                      task.isAdded
                        ? "Already added"
                        : ended
                          ? "Task ended"
                          : unavailable
                            ? "Task unavailable for this day"
                            : `Add ${task.name}`
                    }
                    onClick={() => addTask(task)}
                  >
                    {task.isAdded ? (
                      <Check size={16} aria-hidden="true" />
                    ) : unavailable ? (
                      <Minus size={16} aria-hidden="true" />
                    ) : (
                      <Plus size={16} aria-hidden="true" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </aside>

      <section className="ts-main">
        <div className="ts-heading ts-week-heading">
          <div>
            <p className="page-eyebrow">Timesheet</p>
            <h1 className="page-title">My Tasks</h1>
            <div className="ts-meta">
              <span className="ts-chip">
                <CalendarDays size={14} aria-hidden="true" />
                Week: {weekLabel(start)}
              </span>
              <span className="ts-chip ts-chip-soft">
                Today: {shortDate(today)}
              </span>
            </div>
          </div>
          {/* move to next week ore previous */}
          <div className="row ts-week-nav">
            <button
              className="btn btn-secondary btn-sm"
              disabled={working}
              onClick={() => moveWeek(-1)}
            >
              <ChevronLeft size={16} aria-hidden="true" /> Prev
            </button>
            <button
              className="btn btn-secondary btn-sm"
              disabled={working}
              onClick={() => moveWeek(1)}
            >
              Next <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
          {/* --------------- */}
          <div className="ts-week-status">
            {week && (
              <span className={statusClass(week.status)}>
                {week.status === "Draft"
                  ? "Draft · any day is editable"
                  : statusLabel(week.status)}
              </span>
            )}
          </div>
        </div>

        {loading && <p>Loading week…</p>}
        {error && <p className="error-text">{error}</p>}
        {saveFailed && hasEdits && (
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setSaveFailed(false);
              setError("");
            }}
          >
            Retry save
          </button>
        )}
        {message && (
          <p
            className={
              message.startsWith("Week rejected") ? "error-text" : "ts-success"
            }
          >
            {message}
          </p>
        )}

        {!loading && !week && (
          <button
            className="btn btn-secondary"
            onClick={reloadWeek}
          >
            Retry loading
          </button>
        )}

        {week && (
          <>
            {/* start of the week table */}
            <>
              <div className="card ts-table-scroll">
                <table className="grid ts-week-table">
                  <thead>
                    <tr>
                      <th>Task</th>
                      {days.map((day) => (
                        <th
                          key={day}
                          className={day === selectedDay ? "col-selected" : ""}
                        >
                          <button
                            className="ts-day-button"
                            disabled={busy}
                            onClick={() => selectDay(day)}
                          >
                            {dayLabel(day)}
                            {day === selectedDay && <small>Selected</small>}
                          </button>
                        </th>
                      ))}
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={days.length + 2} className="muted-text">
                          Add an assigned task to start recording hours.
                        </td>
                      </tr>
                    )}

                    {rows.map((row) => {
                      // Calculate the total minutes for this row
                      let sum = 0;

                      for (const cell of row.cells) {
                        sum = sum + displayedMinutes(cell, edits);
                      }

                      return (
                        <tr key={row.projectId}>
                          <td>
                            <strong>{row.projectName}</strong>
                          </td>

                          {days.map((day) => {
                            const cell = row.cells.find(
                              (c) => c.workDate === day,
                            );

                            let content;

                            if (!cell) {
                              content = "—";
                            } else if (locked) {
                              content = timeLabel(cell.minutes);
                            } else {
                              content = (
                                <div className="ts-cell">
                                  <span className="hm">
                                    {timeInput(cell, row, day, "hours", 24)}
                                    <span>:</span>
                                    {timeInput(cell, row, day, "minutes", 59)}
                                  </span>

                                  {day === selectedDay && (
                                    <button
                                      className="ts-remove"
                                      disabled={busy || saving}
                                      onClick={() => removeTask(cell)}
                                      title="Remove task from this day"
                                      aria-label="Remove task from this day"
                                    >
                                      <X size={14} aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                              );
                            }

                            return (
                              <td
                                key={day}
                                className={
                                  day === selectedDay ? "col-selected" : ""
                                }
                                onClick={() => {
                                  if (!busy) {
                                    selectDay(day);
                                  }
                                }}
                              >
                                {content}
                              </td>
                            );
                          })}

                          <td>{timeLabel(sum)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>Day total</td>
                      {dailyTotals.map(({ day, minutes }) => (
                        <td
                          key={day}
                          className={`ts-day-total ${minutes !== 480 ? "error-text ts-day-off" : "ts-day-ok"}`}
                        >
                          {timeLabel(minutes)}
                        </td>
                      ))}
                      <td>{timeLabel(total)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
            {/* end of the week table */}
            <div className="card ts-summary">
              <div className="row">
                <strong>Week total</strong>
                <span className="spacer" />
                <strong className="ts-summary-total">
                  {timeLabel(total)} <span className="muted-text">/ 40h</span>
                </strong>
              </div>
              <div className="ts-progress" aria-hidden="true">
                <span
                  style={{ width: `${Math.min(100, (total / 2400) * 100)}%` }}
                />
              </div>
              <div className="row ts-wrap ts-summary-actions">
                <div className="muted-text ts-rule">{summaryText()}</div>
                <span className="spacer" />
                <button
                  className="btn"
                  disabled={!canSubmit}
                  onClick={submitWeek}
                >
                  Submit week
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
