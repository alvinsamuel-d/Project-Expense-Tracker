// Local accounts: a username and PIN that exist only in this browser.
// The PIN is never stored. It is used to derive the encryption key; a small encrypted "check" value
// tells us whether a PIN is right. Wrong PINs are slowed down, but anyone who copies the browser data
// can still try PINs offline, so a longer PIN (6 to 8 digits) is much safer.
import { PBKDF2_ITERATIONS, decryptJson, deriveKey, encryptJson, fromB64, randomBytes, toB64 } from './crypto.js';
import { createLocalStore } from './localStore.js';

const MAX_FAILED = 5;
const LOCK_MS = 60 * 1000;
const BAD = 'Invalid username or PIN';
const BACKUP_FORMAT = 'expense-tracker-local-backup';

const norm = (u) => String(u || '').trim().toLowerCase();

export function validatePin(pin) {
  if (!/^\d{4,8}$/.test(pin || '')) throw new Error('PIN must be 4 to 8 digits');
}

export async function registerLocal(db, { username, name, pin }) {
  const u = norm(username);
  if (!u) throw new Error('Username is required');
  if (u.length > 60) throw new Error('Username is too long');
  validatePin(pin);
  if (await db.getProfile(u)) throw new Error('That username is already taken on this device');

  const salt = randomBytes(16);
  const key = await deriveKey(pin, salt, PBKDF2_ITERATIONS);
  const profile = {
    username: u,
    name: (name || u).trim().slice(0, 100),
    salt: toB64(salt),
    iterations: PBKDF2_ITERATIONS,
    check: await encryptJson(key, { ok: 'expense-tracker' }),
    failedAttempts: 0,
    lockedUntil: 0,
    createdAt: Date.now(),
  };
  await db.putProfile(profile);
  const store = await createLocalStore({ db, owner: u, key });
  return { store, user: { name: profile.name, email: u, role: 'USER' } };
}

export async function loginLocal(db, { username, pin }) {
  const u = norm(username);
  const profile = await db.getProfile(u);
  if (!profile) throw new Error(BAD);
  const now = Date.now();
  if (profile.lockedUntil > now) {
    throw new Error(`Too many failed attempts. Try again in ${Math.ceil((profile.lockedUntil - now) / 1000)} seconds.`);
  }
  try {
    const key = await deriveKey(String(pin || ''), fromB64(profile.salt), profile.iterations);
    await decryptJson(key, profile.check);
    await db.putProfile({ ...profile, failedAttempts: 0, lockedUntil: 0 });
    const store = await createLocalStore({ db, owner: u, key });
    return { store, user: { name: profile.name, email: u, role: 'USER' } };
  } catch (err) {
    if (err && err.name !== 'OperationError' && err.name !== 'SyntaxError' && !(err instanceof DOMException)) throw err;
    const failed = profile.failedAttempts + 1;
    const locked = failed >= MAX_FAILED;
    await db.putProfile({ ...profile, failedAttempts: locked ? 0 : failed, lockedUntil: locked ? now + LOCK_MS : 0 });
    throw new Error(BAD);
  }
}

export async function profileExists(db, username) {
  return !!(await db.getProfile(norm(username)));
}

/** A file the user can keep anywhere. It is already encrypted; the PIN is needed to open it. */
export async function exportBackup(db, username) {
  const u = norm(username);
  const profile = await db.getProfile(u);
  if (!profile) throw new Error('Profile not found');
  return { format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(), profile, records: await db.getRecords(u) };
}

export async function importBackup(db, bundle, { overwrite = false } = {}) {
  const p = bundle && bundle.profile;
  const ok = bundle && bundle.format === BACKUP_FORMAT && bundle.version === 1 && p && typeof p.username === 'string'
    && typeof p.salt === 'string' && typeof p.check === 'string' && Array.isArray(bundle.records);
  if (!ok) throw new Error('This is not an Expense Tracker backup file');
  const u = norm(p.username);
  // every record must belong to this profile, so a crafted file cannot touch another account
  const records = bundle.records;
  if (!records.every((r) => r && r.owner === u && typeof r.id === 'string' && r.id.startsWith(`${u}:`) && typeof r.blob === 'string')) {
    throw new Error('The backup file is damaged');
  }
  if ((await db.getProfile(u)) && !overwrite) {
    const err = new Error(`A local account named '${u}' already exists on this device`);
    err.code = 'EXISTS';
    throw err;
  }
  await db.deleteOwner(u);
  await db.putProfile({ username: u, name: String(p.name || u).slice(0, 100), salt: p.salt, iterations: Number(p.iterations) || PBKDF2_ITERATIONS,
    check: p.check, failedAttempts: 0, lockedUntil: 0, createdAt: p.createdAt || Date.now() });
  for (const r of records) await db.putRecord({ id: r.id, owner: u, blob: r.blob });
  return { username: u, records: records.length };
}

export async function deleteLocalAccount(db, username) {
  const u = norm(username);
  await db.deleteOwner(u);
  await db.deleteProfile(u);
}

/**
 * Changes the PIN of a local account. The encryption key comes from the PIN, so every record is decrypted with
 * the old key and encrypted again with a new one. Nothing is written until all records have been re-encrypted.
 * The caller must sign the user out afterwards (their in-memory key is now out of date).
 */
export async function changeLocalPin(db, { username, currentPin, newPin }) {
  const u = norm(username);
  validatePin(newPin);
  if (newPin === currentPin) throw new Error('The new PIN must be different from the current one');
  const profile = await db.getProfile(u);
  if (!profile) throw new Error('Profile not found');
  let oldKey;
  try {
    oldKey = await deriveKey(String(currentPin || ''), fromB64(profile.salt), profile.iterations);
    await decryptJson(oldKey, profile.check);
  } catch {
    throw new Error('Current PIN is incorrect');
  }
  const salt = randomBytes(16);
  const newKey = await deriveKey(newPin, salt, PBKDF2_ITERATIONS);
  const rewritten = [];
  for (const rec of await db.getRecords(u)) {
    try {
      rewritten.push({ ...rec, blob: await encryptJson(newKey, await decryptJson(oldKey, rec.blob)) });
    } catch {
      rewritten.push(rec); // already unreadable; keep it untouched
    }
  }
  for (const rec of rewritten) await db.putRecord(rec);
  await db.putProfile({ ...profile, salt: toB64(salt), iterations: PBKDF2_ITERATIONS, check: await encryptJson(newKey, { ok: 'expense-tracker' }), failedAttempts: 0, lockedUntil: 0 });
}
