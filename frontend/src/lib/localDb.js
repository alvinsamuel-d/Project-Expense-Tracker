// Thin promise wrapper over IndexedDB. Stores only encrypted blobs plus the public profile
// (username, salt, an encrypted check value). Amounts, notes and categories are never stored in clear text.

const DB_NAME = 'expense-tracker-local';
const DB_VERSION = 1;

function wrap(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function openLocalDb() {
  const open = indexedDB.open(DB_NAME, DB_VERSION);
  open.onupgradeneeded = () => {
    const db = open.result;
    db.createObjectStore('profiles', { keyPath: 'username' });
    db.createObjectStore('records', { keyPath: 'id' }).createIndex('owner', 'owner');
  };
  return wrap(open).then((db) => createDbApi(db));
}

function createDbApi(db) {
  const store = (name, mode = 'readonly') => db.transaction(name, mode).objectStore(name);
  return {
    getProfile: (username) => wrap(store('profiles').get(username)),
    putProfile: (profile) => wrap(store('profiles', 'readwrite').put(profile)),
    deleteProfile: (username) => wrap(store('profiles', 'readwrite').delete(username)),
    getRecords: (owner) => wrap(store('records').index('owner').getAll(owner)),
    putRecord: (record) => wrap(store('records', 'readwrite').put(record)),
    deleteRecord: (id) => wrap(store('records', 'readwrite').delete(id)),
    async deleteOwner(owner) {
      const tx = db.transaction('records', 'readwrite');
      const keys = await wrap(tx.objectStore('records').index('owner').getAllKeys(owner));
      keys.forEach((k) => tx.objectStore('records').delete(k));
      await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
    },
  };
}

/** In-memory stand-in with the same interface (used by tests). */
export function createMemoryDb() {
  const profiles = new Map();
  const records = new Map();
  return {
    getProfile: async (u) => profiles.get(u),
    putProfile: async (p) => { profiles.set(p.username, structuredClone(p)); },
    deleteProfile: async (u) => { profiles.delete(u); },
    getRecords: async (owner) => [...records.values()].filter((r) => r.owner === owner).map((r) => structuredClone(r)),
    putRecord: async (r) => { records.set(r.id, structuredClone(r)); },
    deleteRecord: async (id) => { records.delete(id); },
    deleteOwner: async (owner) => { for (const [k, r] of records) if (r.owner === owner) records.delete(k); },
    _raw: { profiles, records },
  };
}
