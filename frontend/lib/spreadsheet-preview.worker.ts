/// <reference lib="webworker" />
import {
  parseSpreadsheetBuffer,
  type SpreadsheetPreview,
} from "./spreadsheet-preview-core";

export type SpreadsheetWorkerRequest = {
  id: number;
  buffer: ArrayBuffer;
  fileName: string;
};

export type SpreadsheetWorkerResponse =
  | { id: number; ok: true; preview: SpreadsheetPreview }
  | { id: number; ok: false; error: string };

self.addEventListener(
  "message",
  (event: MessageEvent<SpreadsheetWorkerRequest>) => {
    const { id, buffer, fileName } = event.data;
    try {
      const preview = parseSpreadsheetBuffer(buffer, fileName);
      const response: SpreadsheetWorkerResponse = { id, ok: true, preview };
      self.postMessage(response);
    } catch (error) {
      const response: SpreadsheetWorkerResponse = {
        id,
        ok: false,
        error: error instanceof Error ? error.message : "parse failed",
      };
      self.postMessage(response);
    }
  },
);
