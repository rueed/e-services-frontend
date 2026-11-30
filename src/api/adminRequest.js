// Send HTTP requests to the Backend API
export async function adminRequest(
  path,
  token,
  { method = 'GET', body, signal } = {}
) {
  // 1. Get the Backend URL
  const base = import.meta.env.VITE_API_URL?.replace(/\/+$/, '');

  if (!base) {
    throw new Error('The API address is not configured.');
  }

  // 2. Prepare the request headers
  const headers = {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };

  if (body) {
    headers['Content-Type'] = 'application/json';
  }

  // 3. Prepare the request options
  const options = {
    method: method,
    headers: headers,
    signal: signal ?? AbortSignal.timeout(15000),
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  // 4. Send the HTTP request
  let response;

  try {
    response = await fetch(`${base}/api/${path}`, options);
  } catch (error) {
    if (error.name === 'AbortError') {
      throw error;
    }

    throw new Error(
      'Unable to reach the server. Check your connection and try again.'
    );
  }

  // 5. Handle unsuccessful responses
  if (!response.ok) {
    let message = 'The request could not be completed.';

    if (response.status === 401) {
      message = 'Your session has expired. Please log in again.';
    } else if (response.status === 403) {
      message = 'You do not have permission to perform this action.';
    } else if (response.status === 404) {
      message = 'The requested item was not found.';
    } else if (response.status >= 500) {
      message = 'The server is temporarily unavailable. Please try again.';
    } else {
      const text = await response.text();

      try {
        const data = JSON.parse(text);

        if (typeof data === 'string') {
          message = data;
        } else if (data.errors) {
          message = Object.values(data.errors).flat().join(' ');
        } else {
          message =
            data.detail ||
            data.message ||
            data.title ||
            message;
        }
      } catch {
        if (text && text.length < 500 && !text.includes('<')) {
          message = text;
        }
      }
    }

    const error = new Error(message);
    error.status = response.status;

    throw error;
  }

  // 6. Handle responses without content
  if (response.status === 204) {
    return null;
  }

  // 7. Return the JSON response
  try {
    const data = await response.json();
    return data;
  } catch {
    throw new Error(
      'The server returned an unexpected response. Please try again.'
    );
  }
}


// Check that the API returned an Array
export function requireList(data) {
  if (!Array.isArray(data)) {
    throw new Error('The server returned an unexpected list.');
  }

  return data;
}