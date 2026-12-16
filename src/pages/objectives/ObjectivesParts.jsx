import { useEffect } from 'react';
import { AlertTriangle, Check, Lightbulb, X } from 'lucide-react';
import { formatDate } from './objectiveRules';

// Where the set of objectives is right now: Sent -> Manager review -> Approved.
// status = the overall status of the set (PendingApproval | Approved | Rejected)
export function ApprovalTracker({ status, objectives }) {
  const steps = [
    { title: 'Sent to manager', state: 'done' },
    {
      title: status === 'Rejected' ? 'Sent back for changes' : 'Manager review',
      state: status === 'Approved' ? 'done' : status === 'Rejected' ? 'rejected' : 'current',
    },
    { title: 'Approved', state: status === 'Approved' ? 'done' : '' },
  ];

  // the whole period covered by the objectives
  const starts = objectives.map((o) => o.startDate).filter(Boolean).sort();
  const ends = objectives.map((o) => o.endDate).filter(Boolean).sort();
  const today = new Date().toISOString().slice(0, 10);
  const nextEnd = ends.find((e) => e.slice(0, 10) >= today);

  return (
    <div className="card obj-summary">
      <ol className="obj-steps">
        {steps.map((st, i) => (
          <li key={st.title} className={st.state}>
            <span className="obj-step-dot">
              {st.state === 'done' ? <Check size={14} /> : st.state === 'rejected' ? <X size={14} /> : i + 1}
            </span>
            <span>{st.title}</span>
          </li>
        ))}
      </ol>

      <div className="obj-stats">
        <div>
          <span className="obj-stat-value">{objectives.length}</span>
          <span className="obj-stat-label">Objectives</span>
        </div>
        <div>
          <span className="obj-stat-value">
            {starts.length ? `${formatDate(starts[0])} – ${formatDate(ends[ends.length - 1])}` : '-'}
          </span>
          <span className="obj-stat-label">Period</span>
        </div>
        <div>
          <span className="obj-stat-value">{nextEnd ? formatDate(nextEnd) : '-'}</span>
          <span className="obj-stat-label">Next deadline</span>
        </div>
      </div>
    </div>
  );
}

// Side panel while writing: how many cards are ready + tips for good objectives.
export function WritingGuide({ ready, total, min }) {
  const percent = total === 0 ? 0 : Math.round((ready / total) * 100);
  return (
    <aside className="card obj-guide">
      <h3>Your progress</h3>
      <p className="obj-guide-count">
        <strong>{ready}</strong> of {total} objectives ready
      </p>
      <div className="obj-time-bar"><span style={{ width: `${percent}%` }} /></div>
      <p className="muted-text obj-guide-note">
        {ready >= min && ready === total
          ? 'Everything is ready — you can submit for approval.'
          : `You need at least ${min} complete objectives to submit.`}
      </p>

      <h3 className="obj-guide-tips-title"><Lightbulb size={16} /> Tips for a good objective</h3>
      <ul className="obj-tips">
        <li><strong>Specific</strong> — say exactly what you will achieve.</li>
        <li><strong>Measurable</strong> — add a number or a clear result.</li>
        <li><strong>Achievable</strong> — realistic for the time you have.</li>
        <li><strong>Relevant</strong> — connected to your team's goals.</li>
        <li><strong>Time-bound</strong> — a clear start and end date.</li>
      </ul>
    </aside>
  );
}

// A small confirm popup (instead of the browser's window.confirm).
export function ConfirmDialog({ title, text, confirmLabel, busy, onConfirm, onCancel }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="obj-dialog-overlay" onClick={onCancel}>
      <div className="obj-dialog" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <span className="obj-dialog-icon"><AlertTriangle size={22} /></span>
        <h3>{title}</h3>
        <p>{text}</p>
        <div className="bar-buttons obj-dialog-buttons">
          <button type="button" className="btn-outline" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" onClick={onConfirm} disabled={busy} autoFocus>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
