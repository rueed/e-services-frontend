let initialization;

async function createRecipient() {
  const pair = await crypto.subtle.generateKey({
    name: 'RSA-OAEP', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256',
  }, false, ['unwrapKey', 'wrapKey']);
  const spki = await crypto.subtle.exportKey('spki', pair.publicKey);
  return {
    header: encode(new Uint8Array(spki)),
    open: envelope => decrypt(envelope, pair.privateKey),
  };
}

export function responseRecipient() {
  return initialization ??= createRecipient();
}

export function discardResponseKey() {
  initialization = undefined;
}

function encode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decode(segment) {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) throw new Error();
  const binary = atob(segment.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  // Only the last partial group can have noncanonical padding bits.
  const tail = bytes.length % 3;
  if (tail && !segment.endsWith(encode(bytes.slice(-tail)))) throw new Error();
  return bytes;
}

async function decrypt(envelope, privateKey) {
  if (typeof envelope?.data !== 'string' || Object.keys(envelope).length !== 1) throw new Error();
  const parts = envelope.data.split('.');
  if (parts.length !== 5) throw new Error();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const header = JSON.parse(decoder.decode(decode(parts[0])));
  if (header.alg !== 'RSA-OAEP-256' || header.enc !== 'A256GCM' ||
      header.cty !== 'application/json' || Object.keys(header).length !== 3) throw new Error();

  const [wrapped, iv, ciphertext, tag] = parts.slice(1).map(decode);
  if (wrapped.length !== 256 || iv.length !== 12 || tag.length !== 16) throw new Error();
  const key = await crypto.subtle.unwrapKey(
    'raw', wrapped, privateKey, 'RSA-OAEP', 'AES-GCM', false, ['decrypt'],
  );
  if (key.algorithm.length !== 256) throw new Error();
  const sealed = new Uint8Array(ciphertext.length + tag.length);
  sealed.set(ciphertext);
  sealed.set(tag, ciphertext.length);
  const plaintext = await crypto.subtle.decrypt({
    name: 'AES-GCM', iv, tagLength: 128, additionalData: new TextEncoder().encode(parts[0]),
  }, key, sealed);
  const text = decoder.decode(plaintext);
  JSON.parse(text);
  return text;
}
