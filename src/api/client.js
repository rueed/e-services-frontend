import { getSelectedSessionId, reportUnauthorized } from '../auth/session.js';
import { cookieFetch, ResponseEncryptionError } from './cookieFetch.js';

const BASE_URL = (
  import.meta.env?.VITE_API_URL || globalThis.process?.env?.VITE_API_URL
)?.replace(/\/+$/, '');

export async function apiRequest(path, options = {}) {
  if (!BASE_URL) {
    throw new Error('The API address is not configured. Check VITE_API_URL.');
  }

  const headers = { 'Content-Type': 'application/json', ...options.headers, Accept: 'application/json' };
  const sessionId = getSelectedSessionId();
  if (sessionId) headers['X-Session-Id'] = sessionId;

  let response;
  try {
    response = await cookieFetch(`${BASE_URL}${path}`, { ...options, headers });
  } catch (error) {
    if (error instanceof ResponseEncryptionError) {
      if (error.status === 401) reportUnauthorized(sessionId);
      throw error;
    }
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
      throw Object.assign(new Error('Your session has expired. Please log in again.'), { status: 401 });
    }
    if (response.status === 403) {
      throw Object.assign(new Error('You do not have permission to do this.'), { status: 403 });
    }

    let message = `Request failed (${response.status})`;
    try {
      // ASP.NET errors may use either ProblemDetails.title or message.
      const problem = await response.json();
      if (typeof problem === 'string') message = problem;
      else if (problem.title || problem.message) {
        message = problem.title || problem.message;
      }
    } catch {
      // the body was not JSON, keep the default message
    }
    throw Object.assign(new Error(message), { status: response.status });
  }

  if (response.status === 204) return null;
  // Some endpoints return an empty body, so read it as text first.
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
