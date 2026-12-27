import { jordanMonth } from "./useOvertimePage";

const monthButton =
  "inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[16px] text-(color:--primary) transition-colors hover:bg-(--primary-soft) disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent";

export function MonthNavigation({ month, onChange }) {
  const date = new Date(month + "-01T00:00:00Z");
  const label = date.toLocaleDateString("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  function move(offset) {
    const next = new Date(date);
    next.setUTCMonth(next.getUTCMonth() + offset);
    onChange(next.toISOString().slice(0, 7));
  }

  return (
    <div className="mx-auto mt-5 mb-3 flex w-fit items-center gap-1 rounded-full border border-(--border) bg-(--surface) p-1 [box-shadow:var(--panel-shadow)]">
      <button
        type="button"
        className={monthButton}
        aria-label="Previous month"
        disabled={month === "0001-01"}
        onClick={() => move(-1)}
      >
        ←
      </button>
      <strong
        className="min-w-40 px-2 text-center text-[15px] font-bold text-(color:--text)"
        aria-live="polite"
      >
        {label}
      </strong>
      <button
        type="button"
        className={monthButton}
        aria-label="Next month"
        disabled={month >= jordanMonth()}
        onClick={() => move(1)}
      >
        →
      </button>
    </div>
  );
}
