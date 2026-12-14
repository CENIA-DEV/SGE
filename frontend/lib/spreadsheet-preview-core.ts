import * as XLSX from "xlsx";

export type SpreadsheetSheetPreview = {
  name: string;
  headers: string[];
  rows: string[][];
  totalRows: number;
  /**
   * The first non-blank row as `pandas.read_html` reads it: from column 0,
   * merged cells repeated across their span and whitespace collapsed. Unlike
   * `headers`, which starts at the first filled column and leaves merges
   * blank, its indexes line up across sheets (one per table of an HTML export).
   */
  leadRow: string[];
};

export type SpreadsheetPreview = {
  fileName: string;
  sheets: SpreadsheetSheetPreview[];
};

/**
 * Named entities an HTML export saved as ".xls" can leave in its cells.
 * Deliberately DOM-free (a textarea is not available inside a worker), so it
 * covers Latin-1 plus the punctuation these exports use.
 */
const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  Aacute: "Á",
  Eacute: "É",
  Iacute: "Í",
  Oacute: "Ó",
  Uacute: "Ú",
  ntilde: "ñ",
  Ntilde: "Ñ",
  uuml: "ü",
  Uuml: "Ü",
  auml: "ä",
  ouml: "ö",
  agrave: "à",
  egrave: "è",
  ccedil: "ç",
  iquest: "¿",
  iexcl: "¡",
  ordf: "ª",
  ordm: "º",
  deg: "°",
  laquo: "«",
  raquo: "»",
  ldquo: "“",
  rdquo: "”",
  lsquo: "‘",
  rsquo: "’",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  euro: "€",
  middot: "·",
};

function decodeEntities(text: string): string {
  if (!text.includes("&") || !text.includes(";")) return text;
  return text.replace(
    /&(#\d+|#[xX][\da-fA-F]+|[a-zA-Z][a-zA-Z\d]*);/g,
    (match, body: string) => {
      if (body.startsWith("#")) {
        const code =
          body[1] === "x" || body[1] === "X"
            ? Number.parseInt(body.slice(2), 16)
            : Number.parseInt(body.slice(1), 10);
        return Number.isFinite(code) && code > 0
          ? String.fromCodePoint(code)
          : match;
      }
      return (
        NAMED_ENTITIES[body] ?? NAMED_ENTITIES[body.toLowerCase()] ?? match
      );
    },
  );
}

function cellText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return decodeEntities(value);
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (value instanceof Date) return value.toLocaleString("es-CL");
  return decodeEntities(String(value));
}

function normalizeMatrix(matrix: unknown[][]): string[][] {
  if (matrix.length === 0) return [];
  const width = matrix.reduce((max, row) => Math.max(max, row?.length ?? 0), 0);
  if (width === 0) return [];
  return matrix.map((row) => {
    const cells: string[] = [];
    for (let i = 0; i < width; i++) {
      cells.push(cellText(row?.[i]));
    }
    return cells;
  });
}

/** `pandas.read_html`'s cell text: trimmed, line breaks and runs collapsed. */
function pandasText(text: string): string {
  return text.trim().replace(/[\r\n]+|\s{2,}/g, " ");
}

function sheetCellText(sheet: XLSX.WorkSheet, r: number, c: number): string {
  const dense = sheet["!data"] as XLSX.CellObject[][] | undefined;
  const cell = dense
    ? dense[r]?.[c]
    : (sheet[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined);
  if (!cell || cell.v == null) return "";
  return cellText(cell.w ?? cell.v);
}

function leadRowOf(sheet: XLSX.WorkSheet): string[] {
  const ref = sheet["!ref"];
  if (!ref) return [];
  const { e } = XLSX.utils.decode_range(ref);
  for (let r = 0; r <= e.r; r++) {
    const cells: string[] = [];
    for (let c = 0; c <= e.c; c++) cells.push(sheetCellText(sheet, r, c));
    if (!cells.some((cell) => cell.trim())) continue;
    for (const merge of sheet["!merges"] ?? []) {
      if (merge.s.r > r || merge.e.r < r) continue;
      const value = sheetCellText(sheet, merge.s.r, merge.s.c);
      // `!ref` ends at the last filled cell, so a trailing colspan (the
      // last section's label) reaches past it: pandas spreads it in full.
      for (let c = merge.s.c; c <= merge.e.c; c++) cells[c] = value;
    }
    return Array.from(cells, (cell) => pandasText(cell ?? ""));
  }
  return [];
}

/**
 * Parse spreadsheet bytes into sheet previews for UI tables. Synchronous and
 * CPU-bound: run it in a worker so the UI keeps painting (see
 * `parseSpreadsheetPreview`).
 */
export function parseSpreadsheetBuffer(
  buffer: ArrayBuffer,
  fileName: string,
): SpreadsheetPreview {
  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  const sheets: SpreadsheetSheetPreview[] = [];

  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet) continue;
    const matrix = normalizeMatrix(
      XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: "",
        raw: false,
        blankrows: false,
      }),
    );
    if (matrix.length === 0) {
      sheets.push({ name, headers: [], rows: [], totalRows: 0, leadRow: [] });
      continue;
    }

    const headers = matrix[0].map((h, i) => h.trim() || `Columna ${i + 1}`);
    // Duplicate header labels are common in these exports; the UI keys off the
    // column index, so they are kept verbatim rather than being renamed.
    const dataRows = matrix.slice(1);
    sheets.push({
      name,
      headers,
      rows: dataRows,
      totalRows: dataRows.length,
      leadRow: leadRowOf(sheet),
    });
  }

  return { fileName, sheets };
}

const EMAIL_HEADER_HINTS = ["email", "mail", "correo"];
const RUT_HEADER_HINTS = ["rut", "rolunico"];

/** Fold accents and drop everything but alphanumerics, as the backend does. */
function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function columnMatching(headers: string[], hints: string[]): number {
  return headers.findIndex((header) => {
    const text = normalizeHeader(header);
    return text.length > 0 && hints.some((hint) => text.includes(hint));
  });
}

/**
 * Count applicants the same way the backend does: filled cells of the email
 * column, so trailing totals and note rows are left out. Sheets without that
 * column fall back to a RUT column, and a file with neither is counted by
 * rows rather than reported as empty.
 */
export function countApplicants(preview: SpreadsheetPreview): number {
  let fromEmails = 0;
  let fromRutSheets = 0;
  let fromAllSheets = 0;
  let matchedEmail = false;
  let matchedRut = false;

  for (const sheet of preview.sheets) {
    fromAllSheets += sheet.rows.length;
    const emailColumn = columnMatching(sheet.headers, EMAIL_HEADER_HINTS);
    if (emailColumn >= 0) {
      matchedEmail = true;
      for (const row of sheet.rows) {
        if ((row[emailColumn] ?? "").trim()) fromEmails += 1;
      }
      continue;
    }
    if (columnMatching(sheet.headers, RUT_HEADER_HINTS) >= 0) {
      matchedRut = true;
      fromRutSheets += sheet.rows.length;
    }
  }

  if (matchedEmail) return fromEmails;
  if (matchedRut) return fromRutSheets;
  return fromAllSheets;
}
