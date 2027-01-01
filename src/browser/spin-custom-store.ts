import { MAX_CUSTOM_KITS, validateStoredKit } from '../lib/spin-custom.ts';

const DB_NAME = 'spin-sp16';
const STORE = 'beats';
const KIT_PREFIX = 'spin-kit/';

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Local storage is unavailable in this browser.'));
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open local storage.'));
  });
}

async function withStore<T = void>(mode: IDBTransactionMode, action: (store: IDBObjectStore, done: (value: T) => void) => Pick<IDBRequest, 'onerror' | 'error'>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      let result: T;
      const request = action(store, (value) => {
        result = value;
      });
      if (request) request.onerror = () => reject(request.error);
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error ?? new Error('Local storage write failed.'));
      tx.onerror = () => reject(tx.error ?? new Error('Local storage failed.'));
    });
  } finally {
    if (typeof db.close === 'function') db.close();
  }
}

export function readStore(key: IDBValidKey) {
  return withStore<unknown>('readonly', (store, done) => {
    const req = store.get(key);
    req.onsuccess = () => done(req.result);
    return req;
  });
}

export function writeStore(key: IDBValidKey, value: unknown) {
  return withStore('readwrite', (store) => store.put(value, key));
}

export function deleteStore(key: IDBValidKey) {
  return withStore('readwrite', (store) => store.delete(key));
}

export async function loadLocalSample(id: string) {
  const value = await readStore(id);
  if (value instanceof ArrayBuffer) return value;
  if (ArrayBuffer.isView(value)) return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
  return null;
}

export function storeLocalSample(id: string, bytes: ArrayBuffer | Uint8Array) {
  if (!(bytes instanceof ArrayBuffer)) bytes = new Uint8Array(bytes).buffer;
  return writeStore(id, bytes);
}

export async function loadCustomKits() {
  const keys = await withStore<IDBValidKey[]>('readonly', (store, done) => {
    const req = store.getAllKeys();
    req.onsuccess = () => done((req.result ?? []).filter((key) => typeof key === 'string' && key.startsWith(KIT_PREFIX)));
    return req;
  });
  const records = [];
  for (const key of keys) {
    const raw = await readStore(key);
    const record = validateStoredKit(raw);
    if (record) records.push(record);
  }
  records.sort((a, b) => b.updatedAt - a.updatedAt);
  return records;
}

export async function saveCustomKit(kit: unknown, existingCount = 0) {
  const record = validateStoredKit(kit);
  if (!record) throw Error('That kit could not be saved.');
  if (existingCount >= MAX_CUSTOM_KITS) throw Error('Up to 20 local kits are saved here. Delete one first.');
  await writeStore(KIT_PREFIX + record.id, record);
  return record;
}

export function removeCustomKit(id: string) {
  return deleteStore(KIT_PREFIX + id);
}
