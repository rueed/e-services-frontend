export function dateRangeError(startDate, endDate, today, project) {
  if (!startDate) return "Select a start date.";
  if (startDate < today) return "Start date must be today or later.";
  if (!endDate) return "Select an end date.";
  if (endDate <= startDate) return "End date must be after the start date.";
  if (project && (!project.startDate || !project.endDate)) {
    return "The project needs start and end dates before tasks can be created.";
  }
  if (project && (startDate < project.startDate || endDate > project.endDate)) {
    return "Task dates must be within the project's start and end dates.";
  }
  return "";
}

export function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function addDays(key, count) {
  const date = new Date(`${key}T12:00:00`);
  const newDay = date.getDate() + count;

  date.setDate(newDay);

  return dateKey(date);
}

export function sunday(key) {
  const date = new Date(`${key}T12:00:00`);
  const day = date.getDay(); //get the day of the week 0-4

  return addDays(key, -day);
}

export function weekDays(start) {
  const days = [];

  for (let i = 0; i < 5; i++) {
    days.push(addDays(start, i));
  }

  return days;
}

// "25 Nov"
export function shortDate(key) {
  const date = new Date(`${key}T12:00:00`);

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
}

//  "25 Wed"
export function dayLabel(key) {
  const date = new Date(`${key}T12:00:00`);

  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
  });
}

//22 Nov – 26 Nov 2026"
export function weekLabel(start) {
  const end = addDays(start, 4);
  const startLabel = shortDate(start);
  const endLabel = shortDate(end);
  const year = end.slice(0, 4);

  return `${startLabel} - ${endLabel} ${year}`;
}

//  "8h 05m"
export function timeLabel(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  const formattedMinutes = String(remainingMinutes).padStart(2, "0");

  return `${hours}h ${formattedMinutes}m`;
}

export function dayTotal(rows, day) {
  let total = 0;

  for (const row of rows) {
    for (const cell of row.cells) {
      if (cell.workDate === day) {
        total = total + (cell.minutes || 0);
        break;
      }
    }
  }

  return total;
}

export function statusLabel(status) {
  if (status === "Submitted") {
    return "Pending review";
  }

  return status;
}
// : Return the appropriate CSS class names based on the timesheet status
export function statusClass(status) {
  if (status === "Draft") {
    return "badge badge-info";
  }

  if (status === "Submitted") {
    return "badge badge-warning";
  }

  if (status === "Approved") {
    return "badge badge-success";
  }

  if (status === "Rejected") {
    return "badge badge-danger";
  }

  if (status === "Saved") {
    return "badge badge-info";
  }

  return "badge";
}
