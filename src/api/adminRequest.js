import { getSelectedSessionId, reportUnauthorized } from '../auth/session.js';
import { cookieFetch, ResponseEncryptionError } from './cookieFetch.js';

// Send API requests to the Backend
export async function adminRequest(
  path,
  { method = 'GET', body, signal, csv = false } = {}
) {

  // 1. Get Backend URL
  const base = (import.meta.env?.VITE_API_URL || globalThis.process?.env?.VITE_API_URL)?.replace(/\/+$/, '');

  if (!base) {
    throw new Error('The API address is not configured.');
  }

  let response;
  const sessionId = getSelectedSessionId();

  // 2. Send Request
  try {
    response = await cookieFetch(`${base}/api/${path}`, {
      method,

      signal: signal ?? AbortSignal.timeout(15000),

      headers: {
        Accept: csv ? 'text/csv' : 'application/json',
        ...(sessionId ? { 'X-Session-Id': sessionId } : {}),

        ...(body
          ? { 'Content-Type': 'application/json' }
          : {})
      },

      ...(body
        ? { body: JSON.stringify(body) }
        : {})
    });

  } catch (error) {
    if (error instanceof ResponseEncryptionError) {
      if (error.status === 401) reportUnauthorized(sessionId);
      throw error;
    }

    if (error.name === 'AbortError') {
      throw error;
    }

    throw new Error(
      'Unable to reach the server. Check your connection and try again.',
      { cause: error }
    );
  }

  // 3. Handle Errors
  if (!response.ok) {

    let message = 'The request could not be completed.';

    if (response.status === 401) {
      reportUnauthorized(sessionId);
      message = 'Your session has expired. Please log in again.';

    } else if (response.status === 403) {
      message = 'You do not have permission to perform this action.';

    } else if (response.status === 404) {
      message = 'The requested item was not found.';

    } else if (response.status >= 500) {
      message = 'The server is temporarily unavailable. Please try again.';

    } else {
      const responseText = await response.text();

      try {
        const data = JSON.parse(responseText);

        if (typeof data === 'string') {
          message = data;

        } else if (data.errors) {
          message = Object.values(data.errors)
            .flat()
            .join(' ');

        } else {
          message = data.detail || data.message || data.title || message;
        }

      } catch {
        if (
          responseText &&
          responseText.length < 500 &&
          !responseText.includes('<')
        ) {
          message = responseText;
        }
      }
    }

    const error = new Error(message);
    error.status = response.status;

    throw error;
  }

  if (csv) {
    if (!response.headers.get('content-type')?.toLowerCase().startsWith('text/csv')) {
      throw new Error('Expected a CSV download.');
    }
    return response.blob();
  }

  // 4. Handle Successful Response
  if (response.status === 204) {
    return null;
  }

  try {
    const responseText = await response.text();
    if (!responseText.trim() && method !== 'GET') return null;
    return JSON.parse(responseText);

  } catch {
    throw new Error(
      'The server returned an unexpected response. Please try again.'
    );
  }
}


// 5. Check if Data is a List
export function requireList(data) {

  if (!Array.isArray(data)) {
    throw new Error('The server returned an unexpected list.');
  }

  return data;
}
