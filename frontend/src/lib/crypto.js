// Client-side encryption for "local" mode, using the browser's built-in Web Crypto API.
// The key is derived from the user's PIN (PBKDF2-SHA256) and exists only in memory while logged in.
// Every record is encrypted separately with AES-256-GCM and a fresh random IV.

export const PBKDF2_ITERATIONS = 310000;

const enc = new TextEncoder();
const dec = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;

export function randomBytes(n) {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

export function newId() {
  return globalThis.crypto.randomUUID();
}

export function toB64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function fromB64(str) {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Derives a non-extractable AES-GCM key from the PIN. */
export async function deriveKey(pin, salt, iterations = PBKDF2_ITERATIONS) {
  const material = await subtle().importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Returns base64(iv || ciphertext+tag). */
export async function encryptJson(key, value) {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value))));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv, 0);
  out.set(ct, iv.length);
  return toB64(out);
}

/** Throws if the key is wrong or the data was changed. */
export async function decryptJson(key, b64) {
  const raw = fromB64(b64);
  const plain = await subtle().decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, key, raw.subarray(12));
  return JSON.parse(dec.decode(plain));
}
