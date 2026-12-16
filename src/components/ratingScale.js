// What each rating number means. Used by the rating picker, the read-only
// ratings and the guide on the evaluation pages, so the meaning is the same everywhere.
export const RATING_SCALE = [
  { value: 1, label: 'Unsatisfactory', text: 'The objective was not reached and the result was well below what was planned.' },
  { value: 2, label: 'Needs improvement', text: 'Part of the objective was reached, but important parts are missing.' },
  { value: 3, label: 'Meets expectations', text: 'The objective was reached as planned.' },
  { value: 4, label: 'Exceeds expectations', text: 'The objective was reached with results better than planned.' },
  { value: 5, label: 'Outstanding', text: 'Exceptional results that went far beyond the objective.' },
];

export function ratingLabel(value) {
  return RATING_SCALE.find((r) => r.value === Math.round(value))?.label || '';
}
