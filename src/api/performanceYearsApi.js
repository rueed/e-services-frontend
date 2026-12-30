// Settings > Year Setup (HR / Admin only). See docs/contract.md.
import { apiRequest } from './client';

// GET /api/performance-years -> [{ id, name, startDate, endDate, isCurrent, objectiveCount,
//   selfAssessmentStart, selfAssessmentEnd, managerAssessmentStart, managerAssessmentEnd, assessmentCount }]
export function listPerformanceYears() {
  return apiRequest('/api/performance-years');
}

// POST /api/performance-years  data = { name, startDate, endDate }
export function createPerformanceYear(data) {
  return apiRequest('/api/performance-years', { method: 'POST', body: JSON.stringify(data) });
}

// PUT /api/performance-years/{id}
export function updatePerformanceYear(id, data) {
  return apiRequest(`/api/performance-years/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

// DELETE /api/performance-years/{id}  (only a year without objectives)
export function deletePerformanceYear(id) {
  return apiRequest(`/api/performance-years/${id}`, { method: 'DELETE' });
}

// PUT /api/performance-years/{id}/assessment-windows (Settings > Assessment Setup)
// data = { selfAssessmentStart, selfAssessmentEnd, managerAssessmentStart, managerAssessmentEnd }, all or none (null)
export function setAssessmentWindows(id, data) {
  return apiRequest(`/api/performance-years/${id}/assessment-windows`, { method: 'PUT', body: JSON.stringify(data) });
}
