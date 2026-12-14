// Receipt photos work the same way in both modes; only where the bytes go differs.
import { fromB64, toB64 } from './crypto.js';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_BYTES = 3 * 1024 * 1024;

export async function attachReceipt(store, txnId, file) {
  if (!TYPES.includes(file.type)) throw new Error('Only JPEG, PNG or WebP photos are accepted');
  if (file.size > MAX_BYTES) throw new Error('The photo is larger than 3 MB');
  if (store.mode === 'cloud') return store.saveReceipt(txnId, { file });
  const data = toB64(new Uint8Array(await file.arrayBuffer()));
  return store.saveReceipt(txnId, { contentType: file.type, data, size: file.size });
}

/** Returns an object URL for an <img>. Call URL.revokeObjectURL when done. */
export async function receiptUrl(store, txnId) {
  const r = await store.getReceipt(txnId);
  const blob = r.blob || new Blob([fromB64(r.data)], { type: r.contentType });
  return URL.createObjectURL(blob);
}

/** Applies the receipt choices from the transaction form after the transaction itself was saved. */
export async function applyReceiptChoice(store, txnId, choice) {
  if (!choice) return;
  if (choice.receiptFile) await attachReceipt(store, txnId, choice.receiptFile);
  else if (choice.removeReceipt) await store.deleteReceipt(txnId);
}
