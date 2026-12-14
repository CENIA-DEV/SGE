"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export const RESULTS_PAGE_SIZE = 20;

/**
 * Client-side paging over an already sorted list. `resetKey` sends the view
 * back to the first page whenever the ordering changes, so a re-sort never
 * leaves the reader stranded on a page of unrelated rows.
 */
export function usePagination<T>(
  items: T[],
  resetKey: string,
  pageSize = RESULTS_PAGE_SIZE,
) {
  const [state, setState] = useState({ key: resetKey, page: 1 });
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const requested = state.key === resetKey ? state.page : 1;
  const page = Math.min(requested, pageCount);
  const start = (page - 1) * pageSize;
  return {
    page,
    pageCount,
    start,
    total: items.length,
    pageItems: items.slice(start, start + pageSize),
    setPage: (next: number) => setState({ key: resetKey, page: next }),
  };
}

export function TablePagination({
  page,
  pageCount,
  start,
  shown,
  total,
  onPageChange,
}: {
  page: number;
  pageCount: number;
  start: number;
  shown: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  if (total === 0) return null;
  return (
    <nav
      aria-label="Paginación de postulantes"
      className="border-border mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4"
    >
      <span className="text-muted-foreground text-xs tabular-nums">
        Mostrando {start + 1}–{start + shown} de {total} postulantes
      </span>
      {pageCount > 1 ? (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
            Anterior
          </Button>
          <span className="text-muted-foreground text-xs tabular-nums">
            Página {page} de {pageCount}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1"
            disabled={page >= pageCount}
            onClick={() => onPageChange(page + 1)}
          >
            Siguiente
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      ) : null}
    </nav>
  );
}
