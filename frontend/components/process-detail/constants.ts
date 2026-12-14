export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The only applications format the pipeline reads: the portal's .xls export. */
export const APPLICANTS_ACCEPT = ".xls,application/vnd.ms-excel";

export const APPLICANTS_FORMAT_HINT =
  "Solo se permite el archivo .xls descargado directamente desde el portal.";

// The portal's ".xls" is an HTML table, which is all the pipeline can parse
// (`pandas.read_html`). Same markers and whitespace rule as the backend's
// `looks_like_applicants_export`, so a file accepted here is accepted there.
const EXPORT_MARKERS = ["<!doctype html", "<html", "<table", "<?xml"];
const ASCII_WHITESPACE = new Set([0x20, 0x09, 0x0a, 0x0d, 0x0b, 0x0c]);

async function looksLikeApplicantsExport(file: File): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  let start = 0;
  while (start < head.length && ASCII_WHITESPACE.has(head[start])) start++;
  const text = new TextDecoder("latin1")
    .decode(head.subarray(start))
    .toLowerCase();
  return EXPORT_MARKERS.some((marker) => text.startsWith(marker));
}

/**
 * Why `file` cannot be used as the applications spreadsheet, or null if it can.
 * Mirrors the checks the evaluate endpoint runs, so a bad file is rejected
 * when it is chosen instead of after pressing Evaluar.
 */
export async function applicantsFileError(
  file: File,
): Promise<{ title: string; description: string } | null> {
  if (!file.name.toLowerCase().endsWith(".xls")) {
    return { title: "Formato no válido", description: APPLICANTS_FORMAT_HINT };
  }
  if (file.size === 0) {
    return {
      title: "El archivo está vacío",
      description: APPLICANTS_FORMAT_HINT,
    };
  }
  if (!(await looksLikeApplicantsExport(file))) {
    return {
      title: "El archivo no es la planilla del portal",
      description:
        "Descárgala desde el portal y súbela sin abrirla ni volver a guardarla en Excel.",
    };
  }
  return null;
}
