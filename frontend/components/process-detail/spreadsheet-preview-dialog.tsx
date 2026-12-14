"use client";

import {
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  useTransition,
} from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import {
  parseSpreadsheetPreview,
  type SpreadsheetPreview,
} from "@/lib/parse-spreadsheet-preview";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";

const ROWS_PER_PAGE = 100;

function PreviewSpinner({ label }: { label: string }) {
  return (
    <div className="text-muted-foreground flex min-h-40 flex-1 items-center justify-center gap-2 text-sm">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label}
    </div>
  );
}

function SpreadsheetPreviewBody({
  file,
  fileName,
  onError,
}: {
  file: File | Blob;
  fileName?: string | null;
  onError: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<SpreadsheetPreview | null>(null);
  const [activeSheet, setActiveSheet] = useState(0);
  const [page, setPage] = useState(0);
  // Rendering another sheet or page can take a beat on wide files; the
  // transition keeps the current rows on screen and flags the wait.
  const [switching, startSwitching] = useTransition();
  // Callers pass an inline `onError`, a new function on every render; as an
  // effect dependency it would re-parse the whole workbook on each re-render.
  const handleParseError = useEffectEvent(() => onError());

  useEffect(() => {
    // The component is keyed by file, so it remounts with loading = true.
    let cancelled = false;
    parseSpreadsheetPreview(file, fileName ?? undefined)
      .then((parsed) => {
        if (cancelled) return;
        setPreview(parsed);
        setActiveSheet(0);
        setPage(0);
        if (parsed.sheets.length === 0) {
          toast.message("El archivo no tiene hojas con datos.");
        }
      })
      .catch(() => {
        if (cancelled) return;
        toast.error("No se pudo leer el Excel para previsualizar.");
        handleParseError();
      })
      .finally(() => {
        // Runs on failure too, so the spinner never outlives the parse.
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [file, fileName]);

  const sheet = preview?.sheets[activeSheet] ?? null;
  const pageCount = Math.max(
    1,
    Math.ceil((sheet?.rows.length ?? 0) / ROWS_PER_PAGE),
  );
  const safePage = Math.min(page, pageCount - 1);
  const firstRow = safePage * ROWS_PER_PAGE;
  const pageRows = useMemo(
    () => sheet?.rows.slice(firstRow, firstRow + ROWS_PER_PAGE) ?? [],
    [sheet, firstRow],
  );

  if (loading) {
    return <PreviewSpinner label="Leyendo archivo…" />;
  }

  if (!preview || preview.sheets.length === 0) {
    return (
      <p className="text-muted-foreground py-8 text-center text-sm">
        No hay datos para mostrar.
      </p>
    );
  }

  return (
    <>
      {preview.sheets.length > 1 ? (
        <div className="flex shrink-0 flex-wrap gap-1.5">
          {preview.sheets.map((s, index) => (
            // Sheet names repeat in some exports, so the index is the key.
            <Button
              key={index}
              type="button"
              size="sm"
              variant={index === activeSheet ? "default" : "outline"}
              onClick={() =>
                startSwitching(() => {
                  setActiveSheet(index);
                  setPage(0);
                })
              }
            >
              {s.name}
            </Button>
          ))}
        </div>
      ) : null}

      <div className="border-border relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border">
        {switching ? (
          <div className="bg-background/60 absolute inset-0 z-40 flex items-center justify-center backdrop-blur-[1px]">
            <span className="text-muted-foreground bg-card border-border flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando…
            </span>
          </div>
        ) : null}
        {/* The only scroll container: both scrollbars stay pinned to the box,
            so the horizontal one is reachable at any vertical position. */}
        <div className="min-h-0 flex-1 overflow-auto">
          {!sheet || (sheet.headers.length === 0 && sheet.rows.length === 0) ? (
            <p className="text-muted-foreground p-4 text-sm">
              Esta hoja está vacía.
            </p>
          ) : (
            <table className="w-max min-w-full caption-bottom text-sm">
              <TableHeader>
                {/* Sticky lives on the cells, not the row: wider browser support. */}
                <TableRow className="bg-muted hover:bg-muted">
                  <TableHead className="text-muted-foreground bg-muted sticky top-0 left-0 z-30 w-10">
                    #
                  </TableHead>
                  {sheet.headers.map((header, colIndex) => (
                    // Header labels repeat across columns; key off the position.
                    <TableHead
                      key={colIndex}
                      className="bg-muted sticky top-0 z-20 whitespace-nowrap"
                    >
                      {header}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((row, rowIndex) => (
                  <TableRow key={firstRow + rowIndex}>
                    <TableCell className="text-muted-foreground bg-popover sticky left-0 z-10 tabular-nums">
                      {firstRow + rowIndex + 1}
                    </TableCell>
                    {sheet.headers.map((_, colIndex) => (
                      <TableCell key={colIndex}>
                        {row[colIndex] ?? ""}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </table>
          )}
        </div>
      </div>

      {sheet && sheet.rows.length > 0 ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <p className="text-muted-foreground text-xs">
            Filas {firstRow + 1}–{firstRow + pageRows.length} de{" "}
            {sheet.rows.length}
          </p>
          {pageCount > 1 ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="gap-1"
                onClick={() => startSwitching(() => setPage(safePage - 1))}
                disabled={safePage === 0}
              >
                <ChevronLeft className="h-4 w-4" />
                Anterior
              </Button>
              <span className="text-muted-foreground text-xs tabular-nums">
                Página {safePage + 1} de {pageCount}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="gap-1"
                onClick={() => startSwitching(() => setPage(safePage + 1))}
                disabled={safePage >= pageCount - 1}
              >
                Siguiente
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

export function SpreadsheetPreviewDialog({
  open,
  onOpenChange,
  file,
  fileName,
  loading = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: File | Blob | null;
  fileName?: string | null;
  /** The file is still being downloaded by the caller. */
  loading?: boolean;
}) {
  const sheetMeta =
    file instanceof File
      ? `${file.name}-${file.size}-${file.lastModified}`
      : (fileName ?? "preview");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(90vh,52rem)] w-[calc(100%-2rem)] max-w-5xl flex-col gap-3 overflow-hidden p-5 sm:p-6">
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle>Previsualización del Excel</DialogTitle>
          <DialogDescription>
            {fileName ??
              (file instanceof File ? file.name : "Archivo de postulaciones")}
          </DialogDescription>
        </DialogHeader>

        {!open ? null : loading || !file ? (
          <PreviewSpinner label="Descargando archivo…" />
        ) : (
          <SpreadsheetPreviewBody
            key={sheetMeta}
            file={file}
            fileName={fileName}
            onError={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
