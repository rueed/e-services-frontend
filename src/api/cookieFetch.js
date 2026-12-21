export function cookieFetch(url, options = {}) {
  const headers = { ...options.headers };
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(options.method?.toUpperCase())) {
    headers['X-CSRF'] = '1';
  }
  return fetch(url, { ...options, credentials: 'include', cache: 'no-store', headers });
}
