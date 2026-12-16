// Rules shared by the objectives pages.
export const MIN_OBJECTIVES = 3;

export const emptySlot = {
  id: null,
  title: '',
  description: '',
  startDate: '',
  endDate: '',
};

// the backend sends dates like 2026-11-25T00:00:00Z, the date input needs 2026-11-25
export function toDateInput(value) {
  return value ? String(value).slice(0, 10) : '';
}

// a card the user did not write anything in
export function isBlank(slot) {
  return (
    !slot.title.trim() &&
    !slot.description.trim() &&
    !slot.startDate &&
    !slot.endDate
  );
}

// returns an error message, or '' when the card is fine
export function validateSlot(slot) {
  if (!slot.title.trim()) return 'Please write a title.';
  if (!slot.startDate || !slot.endDate) return 'Please choose the start and end dates.';
  if (slot.endDate <= slot.startDate) return 'The end date must be after the start date.';
  return '';
}

// the shape the API expects
export function toPayload(slot) {
  return {
    title: slot.title.trim(),
    description: slot.description.trim(),
    startDate: `${slot.startDate}T00:00:00Z`,
    endDate: `${slot.endDate}T00:00:00Z`,
  };
}
const DAY = 24 * 60 * 60 * 1000;

// whole days between two yyyy-mm-dd dates
export function daysBetween(start, end) {
  return Math.round((new Date(end) - new Date(start)) / DAY);
}

// "about 3 months" / "6 weeks" / "10 days" — shown under the date fields
export function durationText(start, end) {
  if (!start || !end || end <= start) return '';
  const days = daysBetween(start, end);
  if (days >= 60) return `about ${Math.round(days / 30)} months`;
  if (days >= 14) return `${Math.round(days / 7)} weeks`;
  return `${days} day(s)`;
}

// "12 Jan 2027"
export function formatDate(value) {
  if (!value) return '-';
  return new Date(`${toDateInput(value)}T12:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

// how far we are between the start and end date: { percent, text, tone }
export function timeProgress(start, end) {
  const today = toDateInput(new Date().toISOString());
  const s = toDateInput(start);
  const e = toDateInput(end);
  if (today < s) return { percent: 0, text: `Starts in ${daysBetween(today, s)} day(s)`, tone: '' };
  if (today > e) return { percent: 100, text: 'Period ended', tone: 'ended' };
  const total = Math.max(daysBetween(s, e), 1);
  const left = daysBetween(today, e);
  return {
    percent: Math.round((daysBetween(s, today) / total) * 100),
    text: left === 0 ? 'Ends today' : `${left} day(s) left`,
    tone: left <= 7 ? 'soon' : '',
  };
}
