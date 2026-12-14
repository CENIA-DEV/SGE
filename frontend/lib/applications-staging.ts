/** Client-side staging for applications spreadsheets (IndexedDB). */

const DB_NAME = "sge-applications-staging";
const DB_VERSION = 1;
const STORE = "files";

export type StagedApplicationFile = {
  processId: string;
  name: string;
  type: string;
  size: number;
  buffer: ArrayBuffer;
  savedAt: string;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () =>
      reject(request.error ?? new Error("No se pudo abrir IndexedDB"));
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "processId" });
      }
    };
  });
}

function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Error de IndexedDB"));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Transacción IndexedDB falló"));
    tx.onabort = () =>
      reject(tx.error ?? new Error("Transacción IndexedDB abortada"));
  });
}

function copyBuffer(buffer: ArrayBuffer): ArrayBuffer {
  return buffer.slice(0);
}

export async function saveStagedApplicationFile(
  processId: string,
  file: File,
): Promise<StagedApplicationFile> {
  const buffer = copyBuffer(await file.arrayBuffer());
  const record: StagedApplicationFile = {
    processId,
    name: file.name,
    type: file.type || "application/octet-stream",
    size: file.size,
    buffer,
    savedAt: new Date().toISOString(),
  };
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(record);
    await txDone(tx);
  } finally {
    db.close();
  }
  return {
    ...record,
    buffer: copyBuffer(buffer),
  };
}

export async function getStagedApplicationFile(
  processId: string,
): Promise<StagedApplicationFile | null> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readonly");
    const result = await idbRequest(tx.objectStore(STORE).get(processId));
    await txDone(tx);
    const staged = (result as StagedApplicationFile | undefined) ?? null;
    if (!staged?.buffer) return null;
    return {
      ...staged,
      buffer: copyBuffer(staged.buffer),
    };
  } finally {
    db.close();
  }
}

export async function clearStagedApplicationFile(
  processId: string,
): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(processId);
    await txDone(tx);
  } finally {
    db.close();
  }
}
