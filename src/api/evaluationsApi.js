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
// Pass no rating (or null) to ACCEPT the employee's own rating.
// Pass a rating (1 to 5) to RE-EVALUATE with a different number.
export function reviewObjectiveRating(objectiveId, rating) {
  return apiRequest(`/api/evaluations/objectives/${objectiveId}/review`, {
    method: 'PUT',
    body: JSON.stringify({ rating: rating ?? null }),
  });
}