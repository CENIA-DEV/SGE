import * as XLSX from "xlsx";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;
/** Matches header cells like "correo", "correos electrónicos", "email", etc. */
const EMAIL_HEADER_RE = /correo|email|e[\s-]?mail|mail|electr[oó]nic/i;

export type ParsedEmailList = {
  emails: string[];
  invalid: string[];
  fileName: string;
};

function normalizeCell(value: unknown): string {
  if (value == null) return "";
  return String(value).trim();
}

function normalizeEmail(value: unknown): string | null {
  const text = normalizeCell(value).toLowerCase();
  if (!text) return null;
  return text;
}

function isEmail(value: string): boolean {
  return EMAIL_RE.test(value);
}

function isEmailHeader(value: string): boolean {
  const text = value.trim();
  if (!text || isEmail(text)) return false;
  return EMAIL_HEADER_RE.test(text);
}

/**
 * Read emails from an Excel/CSV file.
 * Supports a header row (e.g. "Correos electrónicos") with emails below,
 * or a plain list of emails in the first column.
 */
export async function parseEmailsFromSpreadsheet(
  file: File,
): Promise<ParsedEmailList> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return { emails: [], invalid: [], fileName: file.name };
  }

  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<(string | number | null)[]>(sheet, {
    header: 1,
    defval: "",
    blankrows: false,
  });

  if (rows.length === 0) {
    return { emails: [], invalid: [], fileName: file.name };
  }

  const headerRow = rows[0].map((cell) => normalizeCell(cell));
  let emailCol = headerRow.findIndex((h) => isEmailHeader(h));
  let startRow = 0;

  if (emailCol >= 0) {
    // First row is a recognized header → emails start on the next row.
    startRow = 1;
  } else {
    const first = normalizeEmail(rows[0][0]);
    if (first && isEmail(first)) {
      // No header: first cell is already an email.
      emailCol = 0;
      startRow = 0;
    } else {
      // First cell looks like a label/header we didn't recognize → skip it.
      emailCol = 0;
      startRow = 1;
    }
  }

  const seen = new Set<string>();
  const emails: string[] = [];
  const invalid: string[] = [];

  for (let i = startRow; i < rows.length; i++) {
    const raw = normalizeEmail(rows[i]?.[emailCol]);
    if (!raw) continue;
    if (!isEmail(raw)) {
      if (!invalid.includes(raw)) invalid.push(raw);
      continue;
    }
    if (seen.has(raw)) continue;
    seen.add(raw);
    emails.push(raw);
  }

  return { emails, invalid, fileName: file.name };
}
