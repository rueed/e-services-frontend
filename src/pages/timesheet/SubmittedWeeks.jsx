import PageHeader from '../../components/PageHeader';
import { useEffect, useState } from "react";
import { api } from "./timesheetApi";
import {
  sunday,
  weekLabel,
  timeLabel,
  statusClass,
  statusLabel,
} from "./helpers";
import EmployeeWeek from "./EmployeeWeek";
import { useKeptState } from "../../hooks/useKeptState.js";

export default function SubmittedWeeks() {
  // State declarations
  const [weeks, setWeeks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [search, setSearch] = useKeptState('timesheet.submittedWeeks.search', "");
  const [weekFilter, setWeekFilter] = useKeptState('timesheet.submittedWeeks.weekFilter', "");
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  // Load submitted weeks and employees
  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setLoading(true);
      setError("");

      try {
        const results = await Promise.all([
          api("/manager/submitted-weeks?status=Submitted"),
          api("/manager/submitted-weeks?status=Approved"),
          api("/manager/submitted-weeks?status=Rejected"),
          api("/manager/employees"),
        ]);

        if (cancelled) {
          return;
        }

        const pending = results[0];
        const approved = results[1];
        const rejected = results[2];
        const people = results[3];

        const allWeeks = [...pending, ...approved, ...rejected];

        allWeeks.sort((a, b) => {
          const dateA = a.submittedAt || "";
          const dateB = b.submittedAt || "";

          return dateB.localeCompare(dateA);
        });

        setWeeks(allWeeks);
        setEmployees(people);
      } catch (error) {
        if (!cancelled) {
          setError(error.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadData();
    //cleanup function called from the React by deafault when the componant disappered
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  // Find employee name by ID
  function employeeName(id) {
    for (const employee of employees) {
      if (employee.id === id) {
        return employee.name || `Employee ${id}`;
      }
    }

    return `Employee ${id}`;
  }

  // Filter submitted weeks
  const filtered = [];

  for (const week of weeks) {
    const name = employeeName(week.employeeId).toLowerCase();
    const searchText = search.toLowerCase();

    const nameMatches = name.includes(searchText);

    let dateMatches = true;

    if (weekFilter !== "") {
      dateMatches = week.weekStartDate === sunday(weekFilter);
    }

    if (nameMatches && dateMatches) {
      filtered.push(week);
    }
  }

  // Count pending submissions
  let pendingCount = 0;

  for (const week of filtered) {
    if (week.status === "Submitted") {
      pendingCount++;
    }
  }

  // Format submission date
  function submittedDate(date) {
    if (!date) {
      return "\u2014";
    }

    return new Date(date).toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  }

  function clearFilters() {
    setSearch("");
    setWeekFilter("");
  }

  function reloadData() {
    setRefresh((previous) => previous + 1);
  }

  // Return from employee timesheet
  function goBack() {
    setSelected(null);
    reloadData();
  }

  // Display selected employee's timesheet
  if (selected) {
    return (
      <EmployeeWeek
        submission={selected}
        employeeName={employeeName(selected.employeeId)}
        onBack={goBack}
      />
    );
  }

  // Display submitted weeks
  return (
    <section className="ts-submitted-weeks">
      <PageHeader section="Timesheet" title="Employees Submitted Timesheets" description="Submitted weeks are sent to the manager for review." />

      {/* Filters */}

      <div className="row ts-wrap ts-filters">
        <input
          className="input"
          placeholder="Search employee"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <label className="row">
          Week
          <input
            className="input"
            type="date"
            value={weekFilter}
            onChange={(event) => setWeekFilter(event.target.value)}
          />
        </label>

        <button className="btn btn-secondary btn-sm" onClick={clearFilters}>
          Clear filters
        </button>

        {!loading && !error && (
          <span className="badge badge-warning ts-pending-count">
            {pendingCount} pending review
          </span>
        )}
      </div>

      {/* Loading message */}

      {loading && <p>Loading submissions...</p>}

      {/* Error message */}

      {error && (
        <p role="alert" className="error-text">
          {error}{" "}
          <button className="btn btn-secondary btn-sm" onClick={reloadData}>
            Retry
          </button>
        </p>
      )}

      {/* Submissions table */}

      {!loading && !error && (
        <div className="card ts-table-scroll">
          <table className="ts-submissions">
            <thead>
              <tr>
                <th scope="col">Employee</th>
                <th scope="col">Week</th>
                <th scope="col">Total hours</th>
                <th scope="col">Submitted</th>
                <th scope="col">Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map((week) => (
                <tr
                  key={`${week.employeeId}-${week.weekStartDate}-${week.status}`}
                >
                  <td>
                    <strong>{employeeName(week.employeeId)}</strong>
                  </td>

                  <td>{weekLabel(week.weekStartDate)}</td>

                  <td>{timeLabel(week.totalMinutes)}</td>

                  <td>{submittedDate(week.submittedAt)}</td>

                  <td>
                    <span className={statusClass(week.status)}>
                      {statusLabel(week.status)}
                    </span>
                  </td>

                  <td>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSelected(week)}
                    >
                      View timesheet
                    </button>
                  </td>
                </tr>
              ))}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan="6" className="muted-text">
                    No matching submissions.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
