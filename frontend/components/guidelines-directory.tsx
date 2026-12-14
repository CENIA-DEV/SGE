"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { SearchField } from "@/components/ui/search-field";
import { EmptyResults } from "@/components/empty-results";
import {
  DirectoryStatCard,
  SortableHead,
  ViewModeToggle,
  compareText,
  dateMs,
  type SortDir,
  type ViewMode,
} from "@/components/directory";
import {
  ProcessCreatedSortSelect,
  type ProcessCreatedSort,
} from "@/components/process-filters";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GuidelineCard } from "@/components/guideline-card";
import {
  deleteGuideline,
  getMe,
  type CurrentUser,
  type Guideline,
} from "@/lib/api";
import { formatDateTime, withSelfSuffix } from "@/lib/session";
import { guidelineCode } from "@/lib/guideline-draft";
import { toast } from "sonner";

type SortKey = "name" | "created_at";

const SORT_DIRECTION_LABEL: Record<SortKey, Record<SortDir, string>> = {
  name: { asc: "A → Z", desc: "Z → A" },
  created_at: { asc: "Más antiguos", desc: "Más recientes" },
};

function compareGuidelines(
  a: Guideline,
  b: Guideline,
  key: SortKey,
  dir: SortDir,
): number {
  const diff =
    key === "created_at"
      ? dateMs(a.created_at) - dateMs(b.created_at)
      : compareText(a.name, b.name);
  return dir === "asc" ? diff : -diff;
}

export function GuidelinesDirectory({
  guidelines,
  title,
  description,
  detailHref,
  onDeleted,
}: {
  guidelines: Guideline[];
  title: string;
  description: string;
  detailHref: (id: string) => string;
  onDeleted: (id: string) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [createdSort, setCreatedSort] = useState<ProcessCreatedSort>("recent");
  const [deleteTarget, setDeleteTarget] = useState<Guideline | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [me, setMe] = useState<CurrentUser | null>(null);

  useEffect(() => {
    let cancelled = false;
    getMe().then((user) => {
      if (!cancelled) setMe(user);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // From the backend, which resolves it with the same helpers the routes
  // enforce with — re-deriving it here missed the scoped-admin grant.
  const canManageGuideline = (g: Guideline) => g.can_edit;

  const onSort = (column: SortKey) => {
    if (sortKey === column) {
      setSortDir((d) => {
        const next = d === "asc" ? "desc" : "asc";
        if (column === "created_at") {
          setCreatedSort(next === "desc" ? "recent" : "oldest");
        }
        return next;
      });
      return;
    }
    setSortKey(column);
    const nextDir = column === "created_at" ? "desc" : "asc";
    setSortDir(nextDir);
    if (column === "created_at") {
      setCreatedSort(nextDir === "desc" ? "recent" : "oldest");
    }
  };

  const onCreatedSort = (value: ProcessCreatedSort) => {
    setCreatedSort(value);
    setSortKey("created_at");
    setSortDir(value === "recent" ? "desc" : "asc");
  };

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const next = guidelines.filter((g) => {
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        guidelineCode(g.id).toLowerCase().includes(q) ||
        (g.created_by_name ?? "").toLowerCase().includes(q)
      );
    });
    next.sort((a, b) => compareGuidelines(a, b, sortKey, sortDir));
    return next;
  }, [guidelines, query, sortKey, sortDir]);

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    const result = await deleteGuideline(deleteTarget.id);
    setDeleting(false);
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo eliminar la pauta.");
      return;
    }
    toast.success("Pauta eliminada.");
    onDeleted(deleteTarget.id);
    setDeleteTarget(null);
  };

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">
            {title}
          </h1>
          <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
            {description}
          </p>
        </div>
      </div>

      <section className="grid grid-cols-1">
        <DirectoryStatCard
          label="Pautas"
          value={guidelines.length}
          hint="En tu biblioteca"
          icon={ClipboardList}
        />
      </section>

      <Card className="border-border bg-card gob-elevation-1 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <SearchField
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, código o creador…"
            className="min-w-[240px] flex-1"
            aria-label="Buscar pautas"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onSort("name")}
          >
            {sortKey === "name" && sortDir === "desc" ? "Z → A" : "A → Z"}
          </Button>
          <ProcessCreatedSortSelect
            value={createdSort}
            onChange={onCreatedSort}
          />
          <ViewModeToggle value={viewMode} onChange={setViewMode} />
        </div>
      </Card>

      {filtered.length === 0 ? (
        <div className="border-border bg-card rounded-lg border">
          <EmptyResults
            title="No se han encontrado pautas"
            description="Prueba con otro término de búsqueda."
          />
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((g) => (
            <GuidelineCard
              key={g.id}
              guideline={g}
              href={detailHref(g.id)}
              onDeleteClick={setDeleteTarget}
              canDelete={canManageGuideline(g)}
              currentUserId={me?.id}
            />
          ))}
        </div>
      ) : (
        <Card className="border-border bg-card overflow-hidden p-0 shadow-none">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Código</TableHead>
                <SortableHead
                  label="Pauta"
                  column="name"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                  directionLabels={SORT_DIRECTION_LABEL}
                />
                <TableHead className="hidden sm:table-cell">
                  Puntaje máximo
                </TableHead>
                <TableHead className="hidden md:table-cell">
                  Creada por
                </TableHead>
                <SortableHead
                  label="Creada"
                  column="created_at"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                  directionLabels={SORT_DIRECTION_LABEL}
                  className="hidden sm:table-cell"
                />
                <TableHead className="hidden sm:table-cell">
                  Última modificación
                </TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((g) => {
                const hasProcesses = g.evaluation_process_count > 0;
                const canManage = canManageGuideline(g);
                return (
                  <TableRow
                    key={g.id}
                    className="hover:bg-accent/50 cursor-pointer"
                    onClick={() => router.push(detailHref(g.id))}
                  >
                    <TableCell className="text-muted-foreground text-xs">
                      {guidelineCode(g.id)}
                    </TableCell>
                    <TableCell>
                      <p className="text-foreground text-sm font-medium">
                        {g.name}
                      </p>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {g.score}%
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-sm md:table-cell">
                      {g.created_by_name
                        ? withSelfSuffix(
                            g.created_by_name,
                            g.created_by_id,
                            me?.id,
                          )
                        : "Plantilla del sistema"}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-sm whitespace-nowrap sm:table-cell">
                      {formatDateTime(g.created_at)}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-sm whitespace-nowrap sm:table-cell">
                      {formatDateTime(g.updated_at)}
                    </TableCell>
                    <TableCell
                      className="text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canManage ? (
                        <div className="flex flex-col items-end gap-1">
                          <TooltipProvider delay={300}>
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="text-destructive hover:bg-destructive/10"
                                    disabled={hasProcesses}
                                    aria-label="Eliminar pauta"
                                    onClick={() => setDeleteTarget(g)}
                                  />
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </TooltipTrigger>
                              <TooltipContent>Eliminar pauta</TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                          {hasProcesses ? (
                            <Badge variant="outline" className="text-[10px]">
                              Con procesos asociados
                            </Badge>
                          ) : null}
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Estás seguro de eliminar la pauta?</DialogTitle>
            <DialogDescription>
              Esta acción eliminará la pauta de forma permanente y no se puede
              deshacer.
            </DialogDescription>
          </DialogHeader>
          {deleteTarget ? (
            <div className="border-border bg-surface rounded-md border px-3 py-2">
              <p className="text-muted-foreground text-xs">Pauta</p>
              <p className="text-foreground text-sm font-medium">
                {deleteTarget.name}
              </p>
              <p className="text-muted-foreground mt-0.5 text-xs">
                Código: {guidelineCode(deleteTarget.id)}
              </p>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={() => void confirmDelete()}
            >
              {deleting ? "Eliminando…" : "Sí, eliminar pauta"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
