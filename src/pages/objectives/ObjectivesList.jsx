import ObjectiveSlot from './ObjectiveSlot';
import { toDateInput } from './objectiveRules';
// Evaluation is paused for this phase — keeping the import commented,
// not deleted, so it's a one-line change to bring back.
// import ObjectiveEvaluation from '../evaluations/ObjectiveEvaluation';

// "Ends in 5 days" / "Overdue by 2 days" under the card
function deadlineInfo(endDate) {
  const days = Math.ceil((new Date(endDate) - new Date()) / (1000 * 60 * 60 * 24));
  if (days < 0) return { text: `Overdue by ${-days} day(s)`, className: 'deadline deadline-late' };
  if (days === 0) return { text: 'Ends today', className: 'deadline deadline-soon' };
  if (days <= 7) return { text: `Ends in ${days} day(s)`, className: 'deadline deadline-soon' };
  return { text: `Ends in ${days} days`, className: 'deadline' };
}

// One submitted objective: the same card as the "Submit objectives" page, but read only.
// The status is shown once, next to the page title.
function ObjectiveCard({ objective }) {
  const value = {
    id: objective.id,
    title: objective.title,
    description: objective.description || '',
    startDate: toDateInput(objective.startDate),
    endDate: toDateInput(objective.endDate),
  };
  const deadline = objective.endDate ? deadlineInfo(objective.endDate) : null;

  return (
    <ObjectiveSlot heading="Objective" value={value} disabled onChange={() => {}}>
      {deadline && <p className={deadline.className}>{deadline.text}</p>}
      {/* Evaluation is paused for this phase:
      {objective.status === 'Approved' && <ObjectiveEvaluation objective={objective} />}
      */}
    </ObjectiveSlot>
  );
}

function ObjectivesList({ objectives }) {
  // the nearest end date first
  const sorted = [...objectives].sort((a, b) => new Date(a.endDate) - new Date(b.endDate));

  return (
    <div className="slots-grid">
      {sorted.map((objective) => (
        <ObjectiveCard key={objective.id} objective={objective} />
      ))}
    </div>
  );
}

export default ObjectivesList;