import { CheckCircle2, Trash2 } from 'lucide-react';
import { durationText, isBlank, validateSlot } from './objectiveRules';

// One objective card the user writes in.
// It has no Save / Submit buttons: those are in the bar under all the cards.
// number = the position shown in the bubble (1, 2, 3...)
function ObjectiveSlot({
  heading,
  number,
  value,
  error,
  disabled,
  onChange,
  onRemove,
  children,
}) {
  function handleChange(event) {
    const { name, value: fieldValue } = event.target;
    onChange({ ...value, [name]: fieldValue });
  }

  // small state tag in the corner, so you can see which cards are finished
  const ready = !validateSlot(value);
  const state = ready ? 'ready' : isBlank(value) ? 'empty' : 'progress';
  const duration = durationText(value.startDate, value.endDate);

  return (
    <div className={`card objective-form slot-${state} ${error ? 'slot-has-error' : ''}`}>
      <div className="slot-head">
        <div className="card-title">
          {number != null && <span className="slot-number">{number}</span>}
          <h2>{heading}</h2>
        </div>

        <div className="slot-head-right">
          {state === 'ready' && (
            <span className="slot-state ready"><CheckCircle2 size={14} /> Ready</span>
          )}
          {state === 'progress' && <span className="slot-state">In progress</span>}
          {state === 'empty' && <span className="slot-state empty">Not started</span>}
          {onRemove && (
            <button
              type="button"
              className="btn-link"
              disabled={disabled}
              onClick={onRemove}
              title="Remove this objective"
            >
              <Trash2 size={15} /> Remove
            </button>
          )}
        </div>
      </div>

      <label>
        Title
        <input
          name="title"
          value={value.title}
          onChange={handleChange}
          disabled={disabled}
          placeholder="e.g. Reduce average ticket response time to under 4 hours"
        />
      </label>

      <label>
        Description
        <textarea
          name="description"
          rows={3}
          value={value.description}
          onChange={handleChange}
          disabled={disabled}
          placeholder="How will you reach it, and how will you measure it?"
        />
      </label>

      <div className="form-row">
        <label>
          Start date
          <input
            type="date"
            name="startDate"
            value={value.startDate}
            onChange={handleChange}
            disabled={disabled}
          />
        </label>

        <label>
          End date
          <input
            type="date"
            name="endDate"
            value={value.endDate}
            min={value.startDate || undefined}
            onChange={handleChange}
            disabled={disabled}
          />
        </label>
      </div>

      {duration && <p className="slot-duration">Duration: {duration}</p>}

      <label className="slot-weight">
        Weight
        <span className="slot-weight-input">
          <input
            type="number"
            name="weight"
            min={1}
            max={100}
            step={1}
            inputMode="numeric"
            value={value.weight ?? ''}
            onChange={handleChange}
            disabled={disabled}
            placeholder="e.g. 30"
          />
          <span aria-hidden="true">%</span>
        </span>
      </label>
      {error && <p className="error">{error}</p>}

      {children}
    </div>
  );
}

export default ObjectiveSlot;
