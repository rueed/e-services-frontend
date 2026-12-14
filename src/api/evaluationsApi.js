// One function per Evaluations endpoint. Components never build URLs themselves.

import { apiRequest } from './client';

// GET /api/evaluations/mine  (an employee sees their own period evaluations)
export function getMyEvaluations() {
  return apiRequest('/api/evaluations/mine');
}

// GET /api/evaluations/team  (Manager only: period evaluations I wrote)
export function getTeamEvaluations() {
  return apiRequest('/api/evaluations/team');
}

// GET /api/evaluations/team-members  (Manager only: people I can evaluate)
// returns [{ id, fullName }]
export function getTeamMembers() {
  return apiRequest('/api/evaluations/team-members');
}

// POST /api/evaluations  (Manager only, period evaluation: period + score + comment)
export function createEvaluation(data) {
  return apiRequest('/api/evaluations', {
    method: 'POST',
    body: JSON.stringify(data),
  });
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

// PUT /api/evaluations/objectives/{id}/signoff
// The employee accepts the manager's re-evaluated rating as final.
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