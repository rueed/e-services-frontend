import { styles } from "../overtime/OvertimeStyles";
import { available, duration } from "./periods";

const usedColor = "#e78321";
const reservedColor = "#8553cb";
const availableColor = "#2f8f5b";

function getChartBackground({ allocated, used, reserved }) {
  if (!allocated) return "var(--border)";

  const usedPercent = (used / allocated) * 100;
  const committedPercent = ((used + reserved) / allocated) * 100;
  return `conic-gradient(
    ${usedColor} 0 ${usedPercent}%,
    ${reservedColor} ${usedPercent}% ${committedPercent}%,
    ${availableColor} ${committedPercent}% 100%
  )`;
}

export default function PeriodBalance({ period }) {
  const chartSegments = [
    { label: "Used", minutes: period.used, color: usedColor },
    { label: "Reserved", minutes: period.reserved, color: reservedColor },
    { label: "Available", minutes: available(period), color: availableColor },
  ];

  const balanceCards = [
    {
      label: "Total Allocated",
      minutes: period.allocated,
      color: "var(--primary)",
    },
    ...chartSegments,
  ];
  const hasInvalidBalance = balanceCards.some(
    ({ minutes }) => minutes < 0 || !Number.isFinite(minutes),
  );
  const chartBackground = hasInvalidBalance
    ? "var(--border)"
    : getChartBackground(period);

  return (
    <>
      {hasInvalidBalance && (
        <p className={styles.fieldError}>
          Inconsistent balance. Check allocated, used and reserved hours with
          HR.
        </p>
      )}
      <div className="grid items-center gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="grid grid-cols-2 gap-3">
          {balanceCards.map((card) => (
            <div
              key={card.label}
              className="rounded-(--radius-sm) border border-(--border) p-3 sm:p-5"
            >
              <div className="text-sm text-(color:--text-muted)">
                {card.label}
              </div>
              <strong
                className="mt-1 block text-xl sm:text-2xl"
                style={{ color: card.color }}
              >
                {duration(card.minutes)}
              </strong>
            </div>
          ))}
        </div>
        <div
          className="flex flex-wrap items-center justify-center gap-6"
          aria-hidden="true"
        >
          <div
            className="grid size-44 place-items-center rounded-full"
            style={{ background: chartBackground }}
          >
            <div className="flex size-32 flex-col items-center justify-center rounded-full bg-(--surface) text-center">
              <strong className="text-xl">{duration(period.allocated)}</strong>
              <span className="text-xs text-(color:--text-muted)">
                Total Allocated
              </span>
            </div>
          </div>
          <div className="grid gap-3 text-sm">
            {chartSegments.map((item) => (
              <div key={item.label} className="flex items-center gap-2">
                <span
                  className="size-3 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                {item.label}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
