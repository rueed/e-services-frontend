import { apiRequest } from "../../api/client.js";

const root = "/api/overtime-periods"; // common endpoint for the overtime preiods
//	Converts backend data into frontend data this process is commonly called data mapping
function toPeriod(row) {
  const updated = new Date(row.lastUpdated.replace(/Z?$/, "Z")); // match the end of the timestamp with an ooptional z
  return {
    id: row.id,
    departmentId: row.departmentId,
    department: row.departmentName,
    start: row.startDate,
    end: row.endDate,
    allocated: row.allocatedMinutes,
    used: row.usedMinutes,
    reserved: row.reservedMinutes,
    updated: updated.toLocaleDateString("sv-SE", { timeZone: "Asia/Amman" }), //Converts the Date object into a formatted date string according to Jordan's timezone.
  };
}

export async function loadPeriods(signal, ownDepartment = false) {
  const data = await apiRequest(
    ownDepartment ? root + "/my-department" : root,
    { signal },
  );
  return data.map(toPeriod); // passing the function itself as a callback if we write this toPeriod() react will execute it automatically
}
//- Creating a new overtime period.
//- Updating an existing overtime period
//- detarmins based on the draft id
export async function savePeriod(draft) {
  const row = await apiRequest(draft.id ? root + "/" + draft.id : root, {
    method: draft.id ? "PUT" : "POST",
    // in the json format we ge tthe fproperitiies name as the bakend ex
    body: JSON.stringify({
      departmentId: Number(draft.departmentId),
      startDate: draft.start,
      endDate: draft.end,
      allocatedMinutes: Math.round(Number(draft.hours) * 60),
    }),
  });
  return toPeriod(row);
}

const formatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDate(date) {
  return formatter.format(new Date(date + "T00:00:00Z"));
}

export function todayInJordan() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Amman" }).format(
    new Date(),
  );
}

export function statusOf(period, today) {
  if (period.start > today) return "Upcoming";
  return period.end < today ? "Previous" : "Current";
}

export function duration(minutes) {
  const absolute = Math.abs(minutes);
  const remainder = absolute % 60;
  return (
    (minutes < 0 ? "−" : "") +
    Math.floor(absolute / 60) +
    "h" +
    (remainder ? " " + remainder + "m" : "")
  );
}

export function available(period) {
  return period.allocated - period.used - period.reserved;
}

export function getPeriodDateRange(period) {
  return period.start + "/" + period.end;
}

export function previousRanges(periods, today) {
  const previous = periods.filter((p) => statusOf(p, today) === "Previous");
  previous.sort(
    (a, b) => a.end.localeCompare(b.end) || a.start.localeCompare(b.start),
  );
  return [...new Set(previous.map(getPeriodDateRange))];
}
