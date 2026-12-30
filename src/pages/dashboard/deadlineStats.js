// Self-assessment / manager deadline numbers for the dashboards. They come from the
// Evaluation data (objectives) plus HR's windows from GET /api/evaluations/windows
// (`windows` is null when HR has not set them for the year).
import { formatDate } from '../objectives/objectiveRules';

function todayInput() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

// whole days from today to a date ("2027-01-02"), 0 = today
export function daysUntil(date) {
  const ms = new Date(`${String(date).slice(0, 10)}T00:00:00`) - new Date(`${todayInput()}T00:00:00`);
  return Math.round(ms / 86400000);
}

// the employee's own card: { value, tone, hint }, from their current objectives
export function mySelfAssessmentCard(objectives, windows) {
  const approved = objectives.filter((o) => o.status === 'Approved');
  if (approved.length === 0 || approved.length < objectives.length) {
    return { value: 'Not started', tone: 'neutral', hint: 'your objectives need to be approved first' };
  }
  if (approved.every((o) => o.managerRating != null)) return { value: 'Completed', tone: 'success', hint: 'your manager has rated every objective' };
  if (approved.every((o) => o.selfRating != null)) return { value: 'Submitted', tone: 'primary', hint: 'waiting for your manager' };
  if (windows?.selfClosed) return { value: 'Missed deadline', tone: 'danger', hint: 'your manager rates them without your self-rating' };
  if (!windows) return { value: 'Not started', tone: 'warning', hint: 'no deadline set for this year' };
  if (windows.selfNotOpenYet) return { value: 'Not started', tone: 'neutral', hint: `opens ${formatDate(windows.selfStart)}` };
  const left = daysUntil(windows.selfEnd);
  return { value: 'Not started', tone: 'warning', hint: left === 0 ? 'last day to rate is today' : `${left} day${left === 1 ? '' : 's'} left to rate` };
}

// the manager's team, one count per employee whose current objectives are all approved
export function teamDeadlineCounts(objectives, windows) {
  if (!windows) return null;
  const byPerson = new Map();
  objectives.forEach((o) => byPerson.set(o.userId, [...(byPerson.get(o.userId) || []), o]));
  const people = [...byPerson.values()].filter((list) => list.every((o) => o.status === 'Approved'));
  if (people.length === 0) return null;
  const selfDone = (list) => list.every((o) => o.selfRating != null);
  return {
    total: people.length,
    submitted: people.filter(selfDone).length,
    missed: windows.selfClosed ? people.filter((l) => !selfDone(l)).length : 0,
    pending: windows.selfClosed ? 0 : people.filter((l) => !selfDone(l)).length,
    waitingOnMe: people.filter((l) => l.some((o) => o.managerRating == null && (o.selfRating != null || windows.selfClosed))).length,
    overdue: windows.managerClosed ? people.filter((l) => l.some((o) => o.managerRating == null)).length : 0,
  };
}
