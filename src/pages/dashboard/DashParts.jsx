// Small building blocks shared by the three dashboards.

// "Sara Ahmad" -> "SA"
function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

export function Avatar({ name }) {
  return <span className="dash-avatar" aria-hidden="true">{initials(name)}</span>;
}

// Panel title with an optional count bubble and an optional link on the right.
export function PanelHead({ title, count, children }) {
  return (
    <div className="dash-panel-head">
      <h3>{title}</h3>
      {count != null && <span className="dash-count">{count}</span>}
      {children && <div className="dash-panel-extra">{children}</div>}
    </div>
  );
}

// One labelled progress bar: "Engineering   4 / 6"
export function ProgressRow({ label, value, total }) {
  const percent = total === 0 ? 0 : Math.round((value / total) * 100);
  return (
    <div className="dash-bar-row">
      <div className="dash-bar-top">
        <span>{label}</span>
        <span className="muted-text">{value} / {total} · {percent}%</span>
      </div>
      <div className="dash-progress">
        <span style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
