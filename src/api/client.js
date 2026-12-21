import { getSelectedSessionId, reportUnauthorized } from '../auth/session.js';
import { cookieFetch } from './cookieFetch.js';

export const BASE_URL = (
  import.meta.env?.VITE_API_URL || globalThis.process?.env?.VITE_API_URL
)?.replace(/\/+$/, '');

export async function apiRequest(path, options = {}) {
  if (!BASE_URL) {
    throw new Error('The API address is not configured. Check VITE_API_URL.');
  }

  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const sessionId = getSelectedSessionId();
  if (sessionId) headers['X-Session-Id'] = sessionId;

  let response;
  try {
    response = await cookieFetch(`${BASE_URL}${path}`, { ...options, headers });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw error;
    }
    throw new Error(
      'Unable to reach the server. Check your connection and try again.',
      { cause: error },
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      reportUnauthorized(sessionId);
      throw new Error('Your session has expired. Please log in again.');
    }
    if (response.status === 403) {
      throw new Error('You do not have permission to do this.');
    }

    let message = `Request failed (${response.status})`;
    try {
      // ASP.NET errors may use either ProblemDetails.title or message.
      const problem = await response.json();
      if (problem.title || problem.message) {
        message = problem.title || problem.message;
      }
    } catch {
      // the body was not JSON, keep the default message
    }
    throw new Error(message);
  }

  // Some endpoints return an empty body, so read it as text first.
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
