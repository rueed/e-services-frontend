import { responseRecipient } from './responseEncryption.js';

export class ResponseEncryptionError extends Error {
  constructor(status, cause, message = 'The server returned an invalid encrypted response.') {
    super(message, { cause });
    this.status = status;
  }
}

export async function cookieFetch(url, options = {}) {
  const { signal } = options;
  const method = options.method?.toUpperCase();
  const headers = { ...options.headers };
  for (const name of Object.keys(headers)) {
    if (name.toLowerCase() === 'x-response-key') delete headers[name];
  }
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) headers['X-CSRF'] = '1';
  const init = { ...options, credentials: 'include', cache: 'no-store', headers };
  if (method === 'OPTIONS') return fetch(url, init);

  // Retain the matching recipient even if logout rotates the page key mid-request.
  signal?.throwIfAborted();
  const recipient = await responseRecipient().catch(cause => {
    signal?.throwIfAborted();
    throw new ResponseEncryptionError(0, cause, 'Could not initialize response encryption.');
  });
  signal?.throwIfAborted();
  headers['X-Response-Key'] = recipient.header;
  const response = await fetch(url, init);
  // A 204 can expose an empty stream, but even '' is illegal in a new 204 Response.
  if (response.status === 204 || method === 'HEAD' || !response.body) return response;

  try {
    return await processResponse(response, recipient, headers, signal);
  } catch (cause) {
    signal?.throwIfAborted();
    if (cause instanceof ResponseEncryptionError || cause.name === 'AbortError') throw cause;
    throw new ResponseEncryptionError(response.status, cause, 'Could not process the server response.');
  }
}

async function processResponse(response, recipient, headers, signal) {
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const json = type === 'application/json' || type?.endsWith('+json');
  const attachment = /^attachment/i.test(response.headers.get('content-disposition'));
  if (headers.Accept !== 'application/json' && (attachment || (type && !json && type !== 'text/plain'))) {
    return response;
  }

  const body = await response.text();
  signal?.throwIfAborted();
  let text = body;
  if (body && !response.ok && type === 'text/plain') {
    // Some endpoints still send plain error messages. Never accept JSON via that path.
    try { JSON.parse(body); } catch { return new Response(body, response); }
    throw new ResponseEncryptionError(response.status);
  }
  if (body) {
    if (type !== 'application/json') throw new ResponseEncryptionError(response.status);
    try {
      text = await recipient.open(JSON.parse(body));
    } catch (cause) {
      throw new ResponseEncryptionError(response.status, cause);
    }
  }
  signal?.throwIfAborted();
  const result = new Response(text, response);
  result.headers.delete('content-length');
  result.headers.delete('content-encoding');
  return result;
}
