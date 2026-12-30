// An objective is the manager's alone: already flagged by the server (the manager rated it
// after the deadline), or still unrated after HR's self-assessment deadline.
// `windows` comes from GET /api/evaluations/windows (null = no windows set).
export function isSelfMissed(objective, windows) {
  return Boolean(objective.selfRatingMissed ||
    (windows?.selfClosed && objective.selfRating == null && objective.evaluationStatus === 'NotRated'));
}
