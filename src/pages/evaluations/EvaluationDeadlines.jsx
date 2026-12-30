import { AlertCircle, CalendarDays } from 'lucide-react';
import { formatDate } from '../objectives/objectiveRules';

// HR's two evaluation windows (Settings > Assessment Setup) on top of the Evaluation flow.
// `windows` comes from GET /api/evaluations/windows and is null when HR has not set them.

// the shared red line on an objective the employee did not rate before the deadline
export const SELF_MISSED_MESSAGE = 'Employee did not submit a self-assessment before the deadline.';

function windowBadge(open, notYet, closed, start) {
  if (open) return { text: 'Open', cls: 'badge-success' };
  if (notYet) return { text: `Opens ${formatDate(start)}`, cls: 'badge-info' };
  if (closed) return { text: 'Closed', cls: '' };
  return { text: `Opens ${formatDate(start)}`, cls: 'badge-info' };
}

// one card with both windows and whether each is open
export function EvaluationWindowsBanner({ windows, year }) {
  if (!windows) return null;
  const rows = [
    ['Self-assessment', windows.selfStart, windows.selfEnd,
      windowBadge(windows.selfOpen, windows.selfNotOpenYet, windows.selfClosed, windows.selfStart)],
    ['Manager evaluation', windows.managerStart, windows.managerEnd,
      windowBadge(windows.managerOpen, !windows.managerOpen && !windows.managerClosed, windows.managerClosed, windows.managerStart)],
  ];
  return (
    <div className="card eval-windows">
      {year && <span className="eval-windows-year">{year.name}</span>}
      {rows.map(([label, start, end, badge]) => (
        <div key={label} className="eval-window">
          <span className="eval-window-label">{label}</span>
          <span className="eval-window-dates"><CalendarDays size={14} /> {formatDate(start)} – {formatDate(end)}</span>
          <span className={`badge ${badge.cls}`}>{badge.text}</span>
        </div>
      ))}
    </div>
  );
}

// "Employee did not submit a self-assessment before the deadline."
export function SelfMissedFlag({ text = SELF_MISSED_MESSAGE }) {
  return (
    <p className="eval-missed-flag" role="status">
      <AlertCircle size={16} /> <span>{text}</span>
    </p>
  );
}
