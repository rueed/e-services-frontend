import { createCipheriv, publicEncrypt, randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';

const encode = value => Buffer.from(value).toString('base64url');

export function seal(header, text, overrides = {}) {
  assert.match(header, /^[A-Za-z0-9_-]{392}$/);
  const key = randomBytes(32);
  const wrapped = publicEncrypt({
    key: Buffer.from(header, 'base64url'), format: 'der', type: 'spki', oaepHash: 'sha256',
  }, key);
  const protectedHeader = encode(JSON.stringify({
    alg: 'RSA-OAEP-256', enc: 'A256GCM', cty: 'application/json', ...overrides,
  }));
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(protectedHeader));
  const ciphertext = Buffer.concat([cipher.update(text), cipher.final()]);
  return { data: [protectedHeader, ...[wrapped, iv, ciphertext, cipher.getAuthTag()].map(encode)].join('.') };
}

export function encryptedFetch(handler) {
  return async (url, options) => {
    const response = await handler(url, options);
    if (!response.headers.get('content-type')?.startsWith('application/json')) return response;
    return Response.json(seal(options.headers['X-Response-Key'], await response.text()), response);
  };
}

// React act drains microtasks, but Web Crypto completes on the native worker pool.
export function withCryptoUpdates(act, mock) {
  const pending = new Set();
  for (const method of ['generateKey', 'exportKey', 'unwrapKey', 'decrypt']) {
    const original = crypto.subtle[method].bind(crypto.subtle);
    mock.method(crypto.subtle, method, (...args) => {
      const task = original(...args);
      pending.add(task);
      return task.finally(() => pending.delete(task));
    });
  }
  return async action => {
    await act(action);
    while (pending.size) await act(async () => { await Promise.allSettled([...pending]); });
  };
}
