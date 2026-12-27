import { styles } from "../overtime/OvertimeStyles";
import { formatDate, previousRanges } from "./periods";

const buttonClassName = styles.managerActionButton + " border border-(--border)";

export default function PeriodNavigation({
  periods,
  today,
  selectedRange,
  currentRange,
  onRangeChange,
  disabled = false,
}) {
  // An empty selection shows current periods after the historical ranges.
  const dateRanges = [...previousRanges(periods, today), ""];
  const selectedIndex = dateRanges.indexOf(selectedRange);
  const previousRange = dateRanges[selectedIndex - 1];
  const nextRange = dateRanges[selectedIndex + 1];

  const displayedRange = selectedRange || currentRange;
  const periodLabel = displayedRange
    ? displayedRange.split("/").map(formatDate).join(" – ")
    : "Current periods";

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label="Previous period"
        className={buttonClassName}
        disabled={disabled || previousRange === undefined}
        onClick={() => onRangeChange(previousRange)}
      >
        ←
      </button>
      <strong className="text-center text-sm">{periodLabel}</strong>
      <button
        type="button"
        aria-label="Next period"
        className={buttonClassName}
        disabled={disabled || nextRange === undefined}
        onClick={() => onRangeChange(nextRange)}
      >
        →
      </button>
    </div>
  );
}
