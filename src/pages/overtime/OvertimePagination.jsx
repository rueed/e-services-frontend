import { styles } from "./OvertimeStyles";
import { jordanMonth } from "./useOvertimePage";

const button = `${styles.managerActionButton} border border-(--border)`;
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

export default function OvertimePagination({
  pageNumber,
  pageSize,
  totalCount,
  changePage,
}) {
  const pages = Math.max(1, Math.ceil(totalCount / pageSize));
  const first = Math.max(1, Math.min(pageNumber - 2, pages - 4));
  const start = totalCount ? (pageNumber - 1) * pageSize + 1 : 0;
  const end = Math.min(totalCount, pageNumber * pageSize);

  return (
    <nav
      aria-label="Request pages"
      className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"
    >
      <span aria-live="polite">
        Showing {start}–{end} of {totalCount} requests
      </span>
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          className={button}
          disabled={pageNumber <= 1}
          onClick={() => changePage(pageNumber - 1)}
        >
          Previous
        </button>
        {Array.from({ length: Math.min(5, pages) }, (_, i) => first + i).map(
          (number) => (
            <button
              key={number}
              type="button"
              aria-current={number === pageNumber ? "page" : undefined}
              className={`${button} aria-[current=page]:bg-(--primary) aria-[current=page]:text-white`}
              onClick={() => number !== pageNumber && changePage(number)}
            >
              {number}
            </button>
          ),
        )}
        <button
          type="button"
          className={button}
          disabled={pageNumber >= pages}
          onClick={() => changePage(pageNumber + 1)}
        >
          Next
        </button>
      </div>
      <label className="flex items-center gap-2 whitespace-nowrap">
        Page size
        <select
          className={styles.filterControl}
          value={pageSize}
          onChange={(event) => changePage(1, Number(event.target.value))}
        >
          {[10, 25, 50].map((size) => (
            <option key={size}>{size}</option>
          ))}
        </select>
      </label>
    </nav>
  );
}
