export type PendingPhysicalLocationFix = {
  id: string;
  sessionId: string;
  userId: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  capturedAt: string;
};

const DB_NAME = 'naijalancers-physical-work-safety';
const STORE_NAME = 'pending-location-fixes';
export const MAX_PENDING_LOCATION_AGE_MS = 5 * 60 * 1000;

const requestToPromise = <T,>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Local location storage failed'));
  });

const openDatabase = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Offline location storage is unavailable on this device'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error || new Error('Could not open offline location storage'));
    request.onblocked = () => reject(new Error('Offline storage is busy; close other NaijaLancers tabs and retry'));
  });

const keyFor = (userId: string, sessionId: string) => userId + ':' + sessionId;

export async function savePendingPhysicalLocationFix(
  fix: Omit<PendingPhysicalLocationFix, 'id'>
): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ ...fix, id: keyFor(fix.userId, fix.sessionId) });
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Could not save pending location'));
      tx.onabort = () => reject(tx.error || new Error('Saving pending location was cancelled'));
    });
  } finally {
    db.close();
  }
}

export async function getPendingPhysicalLocationFix(
  userId: string,
  sessionId: string
): Promise<PendingPhysicalLocationFix | null> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_NAME, 'readonly');
    return (await requestToPromise(tx.objectStore(STORE_NAME).get(keyFor(userId, sessionId)))) || null;
  } finally {
    db.close();
  }
}

export async function deletePendingPhysicalLocationFix(userId: string, sessionId: string): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(keyFor(userId, sessionId));
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Could not clear pending location'));
      tx.onabort = () => reject(tx.error || new Error('Clearing pending location was cancelled'));
    });
  } finally {
    db.close();
  }
}

export async function clearPendingPhysicalLocationFixesForUser(userId: string): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if ((cursor.value as PendingPhysicalLocationFix).userId === userId) cursor.delete();
      cursor.continue();
    };
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Could not clear account location data'));
      tx.onabort = () => reject(tx.error || new Error('Clearing account location data was cancelled'));
    });
  } finally {
    db.close();
  }
}
