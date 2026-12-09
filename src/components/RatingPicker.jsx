// A simple 1 to 5 rating picker, shown as numbered buttons (not stars).
// value: the current rating (1 to 5, or null/undefined if not rated yet).
// onChange: called with the new number when the user clicks a button.
// readOnly: just shows the picked number, no clicking.
export default function RatingPicker({ value, onChange, readOnly = false }) {
  const numbers = [1, 2, 3, 4, 5];

  if (readOnly) {
    return (
      <div className="rating-picker rating-readonly">
        <span className="rating-value">{value ?? '-'} / 5</span>
      </div>
    );
  }

  return (
    <div className="rating-picker" role="radiogroup">
      {numbers.map((n) => (
        <button
          key={n}
          type="button"
          className={`rating-btn ${value === n ? 'rating-selected' : ''}`}
          onClick={() => onChange && onChange(n)}
          aria-label={`Rate ${n} out of 5`}
        >
          {n}
        </button>
      ))}
    </div>
  );
}