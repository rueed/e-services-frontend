import { useCallback, useEffect, useState } from "react";
import { api, overtimeChanged } from "../overtime/OvertimeApi";
import { styles } from "../overtime/OvertimeStyles";
import PeriodBalance from "./PeriodBalance";
import PeriodNavigation from "./PeriodNavigation";
import {
  getPeriodDateRange,
  loadPeriods,
  statusOf,
  todayInJordan,
} from "./periods";

function useDepartmentPeriods() {
  const [departmentName, setDepartmentName] = useState("");
  const [periods, setPeriods] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [refresh, setRefresh] = useState(false);

  const refreshPeriods = useCallback(() => {
    setRefresh((prev) => !prev);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function fetchDepartmentPeriods() {
      try {
        const departmentPeriods = await loadPeriods(signal, true);
        let name = departmentPeriods[0]?.department;
        if (name == null) {
          const employee = await api("/employee", "GET", undefined, signal);
          name = employee.departmentName;
        }
        if (signal.aborted) return;
        setDepartmentName(name);
        setPeriods(departmentPeriods);
        setLoadError("");
      } catch (error) {
        if (!signal.aborted) setLoadError(error.message);
      }
    }

    fetchDepartmentPeriods();
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    window.addEventListener(overtimeChanged, refreshPeriods);
    window.addEventListener("focus", refreshPeriods);
    return () => {
      window.removeEventListener(overtimeChanged, refreshPeriods);
      window.removeEventListener("focus", refreshPeriods);
    };
  }, [refreshPeriods]);

  return { departmentName, periods, loadError, refreshPeriods };
}

export default function OvertimePeriodOverview() {
  const { departmentName, periods, loadError, refreshPeriods } =
    useDepartmentPeriods();
  const [selectedRange, setSelectedRange] = useState("");

  const today = todayInJordan();
  const currentPeriod = periods?.find(
    (period) => statusOf(period, today) === "Current",
  );
  const displayedPeriod = selectedRange
    ? periods.find((period) => getPeriodDateRange(period) === selectedRange)
    : currentPeriod;
  const emptyMessage = periods?.length
    ? "No current overtime period for your department."
    : "No periods configured for your department.";

  return (
    <section className="ot-card mb-5 rounded-(--radius) border border-(--border) bg-(--surface) p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="m-0! text-xl! font-semibold">
          Overtime Period Overview
        </h2>
        {periods && !loadError && (
          <div className="flex flex-wrap items-center gap-2">
            <PeriodNavigation
              periods={periods}
              today={today}
              selectedRange={selectedRange}
              currentRange={currentPeriod && getPeriodDateRange(currentPeriod)}
              onRangeChange={setSelectedRange}
            />
          </div>
        )}
      </div>
      <div className="my-4 flex items-center gap-3">
        <strong>{departmentName}</strong>
        {displayedPeriod && (
          <span className="rounded-full bg-(--primary-soft) px-3 py-1 text-sm text-(color:--primary)">
            {statusOf(displayedPeriod, today)}
          </span>
        )}
      </div>
      {loadError && (
        <p role="alert" className={styles.fieldError}>
          {loadError}{" "}
          <button className={styles.viewButton} onClick={refreshPeriods}>
            Retry
          </button>
        </p>
      )}
      {!loadError && !periods && <p role="status">Loading overtime periods?</p>}
      {!loadError && periods && !displayedPeriod && (
        <p role="status">{emptyMessage}</p>
      )}
      {!loadError && displayedPeriod && (
        <PeriodBalance period={displayedPeriod} />
      )}
    </section>
  );
}
