export const HANDOFF_TTL = 15 * 60_000;
const DB_NAME = "pixjuice-tool-handoff";
const STORE = "images";

export const HANDOFF_PATHS = { sheet: "/sprite-sheet/", upscaler: "/pixel-art-upscaler/" } as const;
export type HandoffTarget = keyof typeof HANDOFF_PATHS;

export interface HandoffImage {
  blob: Blob;
  filename: string;
  effectName: string;
  cellW: number;
  cellH: number;
  cols: number;
  rows: number;
  frameCount: number;
  fps: number;
  loop: boolean;
}

interface HandoffRecord extends HandoffImage {
  target: HandoffTarget;
  id: string;
  expiresAt: number;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: "id" });
      store.createIndex("expiresAt", "expiresAt");
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) db.close();
      else {
        db.onversionchange = () => db.close();
        resolve(db);
      }
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Image handoff storage is blocked"));
    };
  });
}

/** Prune expired payloads as part of every handoff transaction, then close the connection. */
async function transact<T>(now: number, work: (store: IDBObjectStore, result: (value: T) => void) => void): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      let value: T;
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(tx.error ?? new Error("Image handoff canceled"));
      const expired = store.index("expiresAt").openCursor(IDBKeyRange.upperBound(now));
      expired.onsuccess = () => {
        const cursor = expired.result;
        if (!cursor) return;
        cursor.delete();
        cursor.continue();
      };
      work(store, (result) => { value = result; });
    });
  } finally {
    db.close();
  }
}

export async function storeToolHandoff(target: HandoffTarget, image: HandoffImage, now = Date.now()): Promise<string> {
  const id = crypto.randomUUID();
  await transact<void>(now, (store) => {
    store.add({ ...image, target, id, expiresAt: now + HANDOFF_TTL } satisfies HandoffRecord);
  });
  return id;
}

/** Consume once, atomically. A link opened on the wrong tool does not consume the image. */
export function takeToolHandoff(target: HandoffTarget, id: string, now = Date.now()): Promise<HandoffImage | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Promise.resolve(null);
  return transact(now, (store, result) => {
    const request = store.get(id);
    request.onsuccess = () => {
      const record: HandoffRecord | undefined = request.result;
      if (!record || record.target !== target || record.expiresAt <= now) {
        result(null);
        return;
      }
      store.delete(id);
      result(record);
    };
  });
}
