// One short-lived connection per action. Even when an open unblocks later,
// a rejected action must never initialise a database or start a write.
export async function deviceTransaction<T>(
  storage: IDBFactory,
  name: string,
  stores: string[],
  mode: IDBTransactionMode,
  initialise: (db: IDBDatabase) => void,
  run: (tx: IDBTransaction) => IDBRequest<T>,
): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = storage.open(name, 1);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new DOMException("Device storage is blocked", "InvalidStateError"));
    };
    request.onupgradeneeded = () => {
      if (blocked) request.transaction?.abort();
      else initialise(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const connection = request.result;
      connection.onversionchange = () => connection.close();
      if (blocked) connection.close();
      else resolve(connection);
    };
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      tx.onabort = () => reject(tx.error ?? new DOMException("Device transaction aborted", "AbortError"));
      try {
        const request = run(tx);
        tx.oncomplete = () => resolve(request.result);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  } finally {
    db.close();
  }
}
