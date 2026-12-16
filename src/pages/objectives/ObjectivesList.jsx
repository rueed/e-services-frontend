import { CalendarDays, Clock } from 'lucide-react';
import { durationText, formatDate, timeProgress, toDateInput } from './objectiveRules';
// Evaluation is paused for this phase — keeping the import commented,
// not deleted, so it's a one-line change to bring back.
// import ObjectiveEvaluation from '../evaluations/ObjectiveEvaluation';

// One submitted objective, read only (no greyed-out inputs).
// The status is shown once, next to the page title.
function ObjectiveCard({ objective, number }) {
  const start = toDateInput(objective.startDate);
  const end = toDateInput(objective.endDate);
  const progress = start && end ? timeProgress(start, end) : null;

  return (
    <article className="card obj-card">
      <div className="obj-card-head">
        <span className="slot-number">{number}</span>
        <h3>{objective.title}</h3>
      </div>

      {objective.description
        ? <p className="obj-card-desc">{objective.description}</p>
        : <p className="obj-card-desc muted-text">No description.</p>}

      <div className="obj-card-meta">
        <span><CalendarDays size={15} /> {formatDate(start)} → {formatDate(end)}</span>
        {durationText(start, end) && <span><Clock size={15} /> {durationText(start, end)}</span>}
      </div>

      {progress && (
        <div className={`obj-time ${progress.tone}`}>
          <div className="obj-time-top">
            <span>Time elapsed</span>
            <span>{progress.text}</span>
          </div>
          <div className="obj-time-bar"><span style={{ width: `${progress.percent}%` }} /></div>
        </div>
      )}
      {/* Evaluation is paused for this phase:
      {objective.status === 'Approved' && <ObjectiveEvaluation objective={objective} />}
      */}
    </article>
  );
}

function ObjectivesList({ objectives }) {
  // the nearest end date first
  const sorted = [...objectives].sort((a, b) => new Date(a.endDate) - new Date(b.endDate));

  return (
    <div className="obj-cards">
      {sorted.map((objective, index) => (
        <ObjectiveCard key={objective.id} objective={objective} number={index + 1} />
      ))}
    </div>
  );
}

export default ObjectivesList;
