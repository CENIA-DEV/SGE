import {
  parseSpreadsheetBuffer,
  type SpreadsheetPreview,
} from "./spreadsheet-preview-core";
import type {
  SpreadsheetWorkerRequest,
  SpreadsheetWorkerResponse,
} from "./spreadsheet-preview.worker";

export type {
  SpreadsheetPreview,
  SpreadsheetSheetPreview,
} from "./spreadsheet-preview-core";

let worker: Worker | null = null;
let workerUnavailable = false;
let nextRequestId = 0;

function getWorker(): Worker | null {
  if (workerUnavailable || typeof Worker === "undefined") return null;
  if (worker) return worker;
  try {
    worker = new Worker(
      new URL("./spreadsheet-preview.worker.ts", import.meta.url),
    );
    // A worker that dies takes its pending parse with it; the next call
    // creates a fresh one instead of hanging on a dead port.
    worker.addEventListener("error", () => {
      worker?.terminate();
      worker = null;
    });
  } catch {
    workerUnavailable = true;
    worker = null;
  }
  return worker;
}

function parseInWorker(
  instance: Worker,
  buffer: ArrayBuffer,
  fileName: string,
): Promise<SpreadsheetPreview> {
  const id = ++nextRequestId;
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      instance.removeEventListener("message", onMessage);
      instance.removeEventListener("error", onError);
    };
    const onMessage = (event: MessageEvent<SpreadsheetWorkerResponse>) => {
      if (event.data?.id !== id) return;
      cleanup();
      if (event.data.ok) resolve(event.data.preview);
      else reject(new Error(event.data.error));
    };
    const onError = () => {
      cleanup();
      reject(new Error("spreadsheet worker failed"));
    };
    instance.addEventListener("message", onMessage);
    instance.addEventListener("error", onError);
    const request: SpreadsheetWorkerRequest = { id, buffer, fileName };
    instance.postMessage(request, [buffer]);
  });
}

/**
 * Parse an Excel/CSV blob into sheet previews for UI tables.
 *
 * Parsing is CPU-bound and would freeze the page (and the loading spinner
 * with it), so it runs in a worker; the main thread is only used where a
 * worker cannot be created.
 */
export async function parseSpreadsheetPreview(
  source: File | Blob,
  fileName = source instanceof File ? source.name : "archivo.xlsx",
): Promise<SpreadsheetPreview> {
  const buffer = await source.arrayBuffer();
  const instance = getWorker();
  if (instance) {
    try {
      return await parseInWorker(instance, buffer, fileName);
    } catch (error) {
      // The buffer was transferred away, so re-read it before falling back.
      if (buffer.byteLength === 0) {
        return parseSpreadsheetBuffer(await source.arrayBuffer(), fileName);
      }
      throw error;
    }
  }
  return parseSpreadsheetBuffer(buffer, fileName);
}
