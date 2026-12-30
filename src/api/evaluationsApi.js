// One function per Evaluations endpoint. Components never build URLs themselves.

import { apiRequest } from './client';

// GET /api/evaluations/team-members  (Manager only: my active team)
// returns [{ id, fullName, email }]
export function getTeamMembers() {
  return apiRequest('/api/evaluations/team-members');
}

// GET /api/evaluations/team-rating-gap  (Manager only)
// How far my ratings are from my team's self-ratings, over the objectives that have both:
// returns { averageGap: number | null, objectiveCount }  (averageGap is null when the count is 0)
export function getTeamRatingGap() {
  return apiRequest('/api/evaluations/team-rating-gap');
}

// PUT /api/evaluations/objectives/{id}/self
// The employee rates the objective (1 to 5), no text.
export function saveSelfEvaluation(objectiveId, rating) {
  return apiRequest(`/api/evaluations/objectives/${objectiveId}/self`, {
    method: 'PUT',
    body: JSON.stringify({ rating }),
  });
}

// GET /api/evaluations/objectives/pending-evaluation
// For the employee dashboard/page: objectives that are approved but not rated yet.
// returns { count, items: [{ id, title }] }
export function getPendingEvaluation() {
  return apiRequest('/api/evaluations/objectives/pending-evaluation');
}

// PUT /api/evaluations/objectives/{id}/review  (Manager only)
// Pass no rating (or null) to APPROVE the employee's own rating.
// Pass a rating (1 to 5) AND a comment to RE-EVALUATE with a different number —
// the comment is required by the backend whenever a rating is sent.
export function reviewObjectiveRating(objectiveId, rating, comment) {
  return apiRequest(`/api/evaluations/objectives/${objectiveId}/review`, {
    method: 'PUT',
    body: JSON.stringify({ rating: rating ?? null, comment: comment ?? null }),
  });
}

// PUT /api/evaluations/objectives/{id}/reply
// Manager only, after the rating is final (approved as-is or re-evaluated once) and the
// employee asked for review: a message only. The rating does not change.
export function replyToReview(objectiveId, message) {
  return apiRequest(`/api/evaluations/objectives/${objectiveId}/reply`, {
    method: 'PUT',
    body: JSON.stringify({ message }),
  });
}

// PUT /api/evaluations/objectives/{id}/signoff
// The employee accepts the manager's final rating (approved as-is or re-evaluated).
export function signOffObjectiveRating(objectiveId) {
  return apiRequest(`/api/evaluations/objectives/${objectiveId}/signoff`, {
    method: 'PUT',
  });
}

// PUT /api/evaluations/objectives/{id}/request-review
// The employee asks the manager to look again, with a required message.
// Does not change the rating itself — sends it back to the manager's pending list.
export function requestReviewObjectiveRating(objectiveId, message) {
  return apiRequest(`/api/evaluations/objectives/${objectiveId}/request-review`, {
    method: 'PUT',
    body: JSON.stringify({ message }),
  });
}
// GET /api/history/mine  (your own full timeline — objectives + evaluation actions)
export function getMyHistory() {
  return apiRequest('/api/history/mine');
}

// GET /api/history/user/{userId}  (a manager viewing a team member's timeline,
// or HR viewing anyone's)
export function getUserHistory(userId) {
  return apiRequest(`/api/history/user/${userId}`);
}
// GET /api/evaluations/windows -> { year: { id, name, startDate, endDate } | null, windows }
// windows is null when HR has not set them for the year; otherwise
// { selfStart, selfEnd, managerStart, managerEnd, selfNotOpenYet, selfOpen, selfClosed,
//   managerOpen, managerClosed, selfMissedMessage }
export function getEvaluationWindows() {
  return apiRequest('/api/evaluations/windows');
}

// GET /api/evaluations/summary (HR) -> { year, windows, total, selfSubmitted, selfMissed,
//   selfPending, waitingOnManager, managerOverdue, completed } (no counts when windows is null)
export function getEvaluationSummary() {
  return apiRequest('/api/evaluations/summary');
}

// GET /api/evaluations/mine -> my objectives in the evaluation year (latest version).
// The evaluation year is the year whose self-assessment window opened most recently (it can
// be after that year's end), else the calendar year. The Objectives page uses
// getMyObjectives (calendar year) instead.
export function getMyEvaluationObjectives() {
  return apiRequest('/api/evaluations/mine');
}

// GET /api/evaluations/team (Manager) -> my team's objectives in the evaluation year
export function getTeamEvaluationObjectives() {
  return apiRequest('/api/evaluations/team');
}

// the evaluation year's windows plus my / my team's objectives in it, for the dashboard cards
export async function getEvaluationDeadlineData(team = false) {
  const [deadlines, objectives] = await Promise.all([
    getEvaluationWindows(),
    team ? getTeamEvaluationObjectives() : getMyEvaluationObjectives(),
  ]);
  return { ...deadlines, objectives };
}
