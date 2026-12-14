"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ListChecks,
  ClipboardCheck,
  Loader2,
} from "lucide-react";
import {
  getGuidelineScores,
  isEvaluated,
  peekGuidelineScores,
  type EvaluatedGuidelineScoreEntry,
  type EvaluationProcess,
  type GuidelineScoreEntry,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SortableHead } from "@/components/directory/sortable-head";
import { compareText, type SortDir } from "@/components/directory/types";
import {
  candidateName,
  densePlaces,
  formatPoints,
} from "@/lib/guideline-scores";
import { TablePagination, usePagination } from "./table-pagination";
import { ViewProfileLink } from "./view-profile-link";

type SortKey = "place" | "name" | "score" | "compliance";

const SORT_LABELS: Record<SortKey, Record<SortDir, string>> = {
  place: { asc: "mejor primero", desc: "peor primero" },
  name: { asc: "A-Z", desc: "Z-A" },
  score: { asc: "mayor primero", desc: "menor primero" },
  compliance: { asc: "mayor primero", desc: "menor primero" },
};

/** The per-criterion breakdown shown when a row is expanded. */
function CandidateDetail({ entry }: { entry: EvaluatedGuidelineScoreEntry }) {
  const details = entry.evaluation;
  return (
    <div className="space-y-4 py-2">
      {details.evaluation_summary ? (
        <p className="text-muted-foreground text-sm">
          {details.evaluation_summary}
        </p>
      ) : null}
      {details.factors_evaluation.map((factor) => (
        <div
          key={factor.factor_name}
          className="border-border bg-surface rounded-lg border p-3"
        >
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-foreground text-sm font-semibold">
              {factor.factor_name}
            </p>
            <span className="text-foreground text-xs font-medium tabular-nums">
              {formatPoints(factor.factor_score)} /{" "}
              {formatPoints(factor.factor_max_score)} pts
            </span>
          </div>
          {factor.subfactors.map((subfactor) => (
            <div key={subfactor.subfactor_name} className="mt-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-foreground text-xs font-medium">
                  {subfactor.subfactor_name}
                </p>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {formatPoints(subfactor.subfactor_score)} /{" "}
                  {formatPoints(subfactor.subfactor_max_score)} pts
                </span>
              </div>
              <ul className="mt-2 space-y-2">
                {/* Only the criterion the candidate landed on; the unmet
                    alternatives of the same subfactor add nothing. */}
                {subfactor.criteria_evaluations
                  .filter((criterion) => criterion.is_met)
                  .map((criterion) => (
                    <li
                      key={criterion.criterion_description}
                      className="flex items-start gap-2"
                    >
                      <ArrowRight
                        className="text-primary mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-foreground text-xs">
                            {criterion.criterion_description}
                          </span>
                          <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                            {formatPoints(criterion.assigned_points)} /{" "}
                            {formatPoints(criterion.max_points)}
                          </span>
                        </div>
                        {criterion.verbatim_evidence ? (
                          <p className="text-muted-foreground mt-1 text-[11px] break-words">
                            Evidencia: «{criterion.verbatim_evidence}»
                          </p>
                        ) : null}
                      </div>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** An applicant the pipeline could not score: listed, but never as a 0. */
function UnevaluatedRow({ entry }: { entry: GuidelineScoreEntry }) {
  return (
    <TableRow>
      <TableCell className="text-muted-foreground tabular-nums">—</TableCell>
      <TableCell className="text-foreground min-w-[10rem] font-medium whitespace-normal">
        {candidateName(entry)}
      </TableCell>
      <TableCell colSpan={2} className="whitespace-normal">
        <p className="text-muted-foreground text-xs font-medium">No evaluado</p>
        {entry.error ? (
          <p className="text-muted-foreground mt-0.5 text-[11px] break-words">
            {entry.error}
          </p>
        ) : null}
      </TableCell>
      <TableCell className="text-right">
        <div className="flex items-center justify-end gap-2">
          <ViewProfileLink cvId={entry.cv_id} />
        </div>
      </TableCell>
    </TableRow>
  );
}

export function GuidelineScoresPanel({
  process,
}: {
  process: EvaluationProcess;
}) {
  // Tagged with the process it belongs to, like the ranking panel.
  const [loaded, setLoaded] = useState<{
    id: string;
    entries?: GuidelineScoreEntry[];
    missing?: boolean;
    error?: string;
  } | null>(() => {
    const cached = peekGuidelineScores(process.id);
    if (cached === undefined) return null;
    return cached.available
      ? { id: process.id, entries: cached.entries }
      : { id: process.id, missing: true };
  });
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const processId = process.id;
  useEffect(() => {
    if (loaded?.id === processId) return;
    let cancelled = false;
    void getGuidelineScores(process).then((result) => {
      if (cancelled) return;
      setLoaded(
        result.ok && result.scores
          ? result.scores.available
            ? { id: processId, entries: result.scores.entries }
            : { id: processId, missing: true }
          : {
              id: processId,
              error:
                result.error ?? "No se pudo cargar la evaluación por pauta.",
            },
      );
    });
    return () => {
      cancelled = true;
    };
    // The process object is rebuilt on every refresh; only its identity matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processId]);

  const current = loaded?.id === processId ? loaded : null;
  const entries = current?.entries;
  const [sortKey, setSortKey] = useState<SortKey>("place");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const places = useMemo(() => densePlaces(entries ?? []), [entries]);

  const sorted = useMemo(() => {
    const next = [...(entries ?? [])];
    const factor = sortDir === "asc" ? 1 : -1;
    next.sort((a, b) => {
      const byName = compareText(candidateName(a), candidateName(b));
      if (sortKey === "name") return factor * byName;
      // Applicants without a score stay last whichever way the column runs.
      if (!isEvaluated(a) || !isEvaluated(b)) {
        return Number(!isEvaluated(a)) - Number(!isEvaluated(b)) || byName;
      }
      let diff = 0;
      if (sortKey === "place")
        diff = (places.get(a.cv_id) ?? 0) - (places.get(b.cv_id) ?? 0);
      else if (sortKey === "score") diff = b.score - a.score;
      else
        diff =
          b.evaluation.compliance_percentage -
          a.evaluation.compliance_percentage;
      return factor * diff || byName;
    });
    return next;
  }, [entries, places, sortKey, sortDir]);

  const pagination = usePagination(sorted, `${sortKey}-${sortDir}`);

  // A run whose pipeline skipped the pauta scorer: not an error, just nothing.
  if (current?.missing) {
    return (
      <Card className="border-border bg-card p-6 shadow-none">
        <p className="text-muted-foreground text-sm">
          Este proceso no tiene evaluación por pauta.
        </p>
      </Card>
    );
  }

  const onSort = (column: SortKey) => {
    if (column === sortKey) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
      return;
    }
    setSortKey(column);
    setSortDir("asc");
  };

  const toggle = (cvId: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(cvId)) next.delete(cvId);
      else next.add(cvId);
      return next;
    });

  const sortProps = {
    sortKey,
    sortDir,
    onSort,
    directionLabels: SORT_LABELS,
  };

  return (
    <Card className="border-border bg-card p-6 shadow-none">
      <div className="flex items-center gap-2">
        <ClipboardCheck className="text-primary h-4 w-4" />
        <h3 className="text-foreground text-sm font-semibold">
          Ranking de postulantes según evaluación de la pauta
        </h3>
      </div>
      <p className="text-muted-foreground mt-1 text-xs">
        Puntaje de cada postulante en los factores y criterios de la pauta,
        generado por el motor de evaluación. Usa «Ver detalle» en cada fila para
        ver el puntaje y la evidencia de cada criterio.
      </p>

      <div className="mt-4">
        {current === null ? (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando evaluación por pauta…
          </p>
        ) : current.error ? (
          <p className="text-error text-sm">{current.error}</p>
        ) : !sorted.length ? (
          <p className="text-muted-foreground text-sm">
            La evaluación por pauta llegó vacía.
          </p>
        ) : (
          <TooltipProvider delay={200}>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableHead
                      label="#"
                      column="place"
                      className="w-16"
                      {...sortProps}
                    />
                    <SortableHead
                      label="Postulante"
                      column="name"
                      {...sortProps}
                    />
                    <SortableHead
                      label="Puntaje"
                      column="score"
                      {...sortProps}
                    />
                    <SortableHead
                      label="Cumplimiento"
                      column="compliance"
                      className="min-w-[7rem]"
                      {...sortProps}
                    />
                    <TableHead>
                      <span className="sr-only">Acciones</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagination.pageItems.map((entry) => {
                    if (!isEvaluated(entry)) {
                      return <UnevaluatedRow key={entry.cv_id} entry={entry} />;
                    }
                    const open = expanded.has(entry.cv_id);
                    const pct = Math.min(
                      Math.max(entry.evaluation.compliance_percentage, 0),
                      100,
                    );
                    return (
                      <Fragment key={entry.cv_id}>
                        <TableRow>
                          <TableCell className="text-muted-foreground tabular-nums">
                            {places.get(entry.cv_id)}
                          </TableCell>
                          <TableCell className="text-foreground min-w-[10rem] font-medium whitespace-normal">
                            {candidateName(entry)}
                          </TableCell>
                          <TableCell className="text-foreground font-semibold tabular-nums">
                            {formatPoints(entry.evaluation.total_score)} /{" "}
                            {formatPoints(entry.evaluation.max_total_score)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="bg-muted/60 h-1.5 flex-1 overflow-hidden rounded-full">
                                <div
                                  className="bg-primary h-full rounded-full"
                                  style={{ width: `${Math.max(pct, 2)}%` }}
                                />
                              </div>
                              <span className="text-foreground w-10 text-right text-xs tabular-nums">
                                {pct.toFixed(0)}%
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                type="button"
                                variant={open ? "secondary" : "default"}
                                size="sm"
                                onClick={() => toggle(entry.cv_id)}
                                aria-expanded={open}
                                aria-label={
                                  open ? "Ocultar detalle" : "Ver detalle"
                                }
                                title={open ? "Ocultar detalle" : "Ver detalle"}
                                className="gap-1.5 whitespace-nowrap"
                              >
                                {open ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ListChecks className="h-3.5 w-3.5" />
                                )}
                                <span className="hidden xl:inline">
                                  {open ? "Ocultar detalle" : "Ver detalle"}
                                </span>
                              </Button>
                              <ViewProfileLink cvId={entry.cv_id} />
                            </div>
                          </TableCell>
                        </TableRow>
                        {open ? (
                          <TableRow className="hover:bg-transparent">
                            <TableCell
                              colSpan={5}
                              className="whitespace-normal"
                            >
                              <CandidateDetail entry={entry} />
                            </TableCell>
                          </TableRow>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <TablePagination
              page={pagination.page}
              pageCount={pagination.pageCount}
              start={pagination.start}
              shown={pagination.pageItems.length}
              total={pagination.total}
              onPageChange={pagination.setPage}
            />
          </TooltipProvider>
        )}
      </div>
    </Card>
  );
}
