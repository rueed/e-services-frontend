// Settings > Year Setup (HR / Admin only). See docs/contract.md.
import { apiRequest } from './client';

// GET /api/performance-years -> [{ id, name, startDate, endDate, isCurrent, objectiveCount }]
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
