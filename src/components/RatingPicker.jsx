import { RATING_SCALE, ratingLabel } from './ratingScale';

// A 1 to 5 rating picker. Every number has a meaning (see ratingScale.js),
// shown under the number, and the full description of the picked one below.
// value: the current rating (1 to 5, or null/undefined if not rated yet).
// onChange: called with the new number when the user clicks an option.
// readOnly: just shows the number, a 5-step bar and its meaning, no clicking.
export default function RatingPicker({ value, onChange, readOnly = false }) {
  if (readOnly) {
    if (value == null) {
      return <span className="rating-chip rating-chip-empty">Not rated</span>;
    }
    return (
      <span className="rating-chip" title={RATING_SCALE.find((r) => r.value === value)?.text}>
        <span className="rating-chip-number">{value}<small>/5</small></span>
        <span className="rating-steps" aria-hidden="true">
          {RATING_SCALE.map((r) => (
            <span key={r.value} className={r.value <= value ? 'on' : ''} />
          ))}
        </span>
        <span className="rating-chip-label">{ratingLabel(value)}</span>
      </span>
    );
  }

  const picked = RATING_SCALE.find((r) => r.value === value);

  return (
    <div className="rating-choose">
      <div className="rating-picker rating-scale" role="radiogroup">
        {RATING_SCALE.map((r) => (
          <button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={value === r.value}
            className={`rating-btn rating-option ${value === r.value ? 'rating-selected' : ''}`}
            onClick={() => onChange && onChange(r.value)}
            title={r.text}
          >
            <span className="rating-option-number">{r.value}</span>
            <span className="rating-option-label">{r.label}</span>
          </button>
        ))}
      </div>
      <p className={`rating-meaning ${picked ? '' : 'empty'}`}>
        {picked ? <><strong>{picked.label}:</strong> {picked.text}</> : 'Pick the number that best describes the result.'}
      </p>
    </div>
  );
}
