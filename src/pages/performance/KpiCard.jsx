// A number card with an icon bubble.
// tone = primary | success | warning | danger | neutral
export default function KpiCard({ label, value, icon, tone = 'primary' }) {
  return (
    <div className={`kpi kpi-${tone}`}>
      <span className="kpi-icon" aria-hidden="true">{icon}</span>
      <div>
        <div className="kpi-value">{value}</div>
        <div className="kpi-label">{label}</div>
      </div>
    </div>
  );
}