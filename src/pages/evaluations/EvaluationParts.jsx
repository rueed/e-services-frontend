import { useState } from 'react';
import { Check, ChevronDown, Info } from 'lucide-react';
import { RATING_SCALE } from '../../components/ratingScale';

// "What do the numbers mean?" — the full rating scale, can be folded away.
export function RatingGuide({ defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="card rating-guide">
      <button type="button" className="rating-guide-head" onClick={() => setOpen((o) => !o)}>
        <Info size={17} />
        <span>What do the ratings mean?</span>
        <ChevronDown size={18} className={`rating-guide-arrow ${open ? 'open' : ''}`} />
      </button>
      {open && (
        <ul className="rating-guide-list">
          {RATING_SCALE.map((r) => (
            <li key={r.value}>
              <span className="rating-guide-number">{r.value}</span>
              <div>
                <strong>{r.label}</strong>
                <p>{r.text}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Where the evaluation is: Self-rating -> Manager review -> Your response -> Done.
// current = index of the step in progress (4 = everything done)
export function EvaluationSteps({ current, stats }) {
  const steps = ['Self-rating', 'Manager review', 'Your response', 'Completed'];
  return (
    <div className="card obj-summary">
      <ol className="obj-steps">
        {steps.map((title, i) => {
          const state = i < current ? 'done' : i === current ? 'current' : '';
          return (
            <li key={title} className={state}>
              <span className="obj-step-dot">{state === 'done' ? <Check size={14} /> : i + 1}</span>
              <span>{title}</span>
            </li>
          );
        })}
      </ol>
      <div className="obj-stats">
        {stats.map((s) => (
          <div key={s.label}>
            <span className="obj-stat-value">{s.value}</span>
            <span className="obj-stat-label">{s.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// "Manager rated 1 higher" / "Same rating" under a card that has both ratings
export function RatingDifference({ self, manager }) {
  if (self == null || manager == null) return null;
  const diff = manager - self;
  if (diff === 0) return <p className="rating-diff same">Your manager agreed with your rating.</p>;
  return (
    <p className={`rating-diff ${diff > 0 ? 'up' : 'down'}`}>
      Your manager rated {Math.abs(diff)} {diff > 0 ? 'higher' : 'lower'} than you.
    </p>
  );
}
