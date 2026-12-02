import { addDays } from "./helpers";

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

export default function DateFields({
  today,
  earliestDate = today,
  latestDate,
  startDate,
  endDate,
  setStartDate,
  setEndDate,
  disabled,
}) {
  const minEndDate = addDays(startDate > earliestDate ? startDate : earliestDate, 1);
  const maxStartDate = latestDate ? addDays(latestDate, -1) : undefined;

  function changeStartDate(event) {
    const date = event.target.value;
    setStartDate(date);
    if (endDate && (!date || endDate <= date || endDate <= today)) {
      setEndDate("");
    }
  }

  return (
    <>
      <div className="ts-date-pair">
        <label className="field">
          Start date
          <input
            className="input"
            type="date"
            required
            min={earliestDate}
            max={maxStartDate}
            value={startDate}
            onChange={changeStartDate}
            disabled={disabled}
          />
        </label>
        <label className="field">
          End date
          <input
            className="input"
            type="date"
            required
            min={minEndDate}
            max={latestDate}
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            disabled={disabled || !startDate}
          />
        </label>
      </div>
      <small className="muted-text">
        Start date must be today or later. End date must be after the start date.
      </small>
    </>
  );
}
