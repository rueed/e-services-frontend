// A number card with an icon bubble.
// tone = primary | success | warning | danger | neutral
// hint = optional small line under the label (e.g. "75% of the company")
export default function KpiCard({ label, value, icon, tone = 'primary', hint }) {
  return (
    <div className={`kpi kpi-${tone}`}>
      <span className="kpi-icon" aria-hidden="true">{icon}</span>
      <div>
        <div className="kpi-value">{value}</div>
        <div className="kpi-label">{label}</div>
        {hint && <div className="kpi-hint">{hint}</div>}
      </div>
    </div>
  );
}
