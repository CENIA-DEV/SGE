"use client";

import { useEffect, useMemo, useState } from "react";
import { ClipboardCheck, Loader2, ListOrdered } from "lucide-react";
import {
  getProcessResults,
  peekProcessResults,
  type EvaluationProcess,
  type EvaluationResultEntry,
} from "@/lib/api";
import { METRICS, normalize, type MetricKey } from "@/lib/evaluation-metrics";
import { Card } from "@/components/ui/card";
import { compareText, type SortDir } from "@/components/directory/types";
import { EmptyResults } from "@/components/empty-results";
import { GuidelineScoresPanel } from "./guideline-scores-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePagination } from "./table-pagination";
import { SectionCard } from "./results-primitives";
import { ResultsRankingTable, type SortKey } from "./results-ranking-table";

export function ProcessResultsPanel({
  process,
}: {
  process: EvaluationProcess;
}) {
  // `cvs_url` is set the moment a run starts, so it does not mean "evaluated".
  // Completion comes from the pipeline callback, same criterion the header uses.
  const evaluated = process.status === "completed" || Boolean(process.results);
  const [sortKey, setSortKey] = useState<SortKey>("rank");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  // Tagged with the process it belongs to, so switching process reads as
  // "loading" without an effect having to reset the state first.
  const [loaded, setLoaded] = useState<{
    id: string;
    entries?: EvaluationResultEntry[];
    error?: string;
  } | null>(() => {
    // Start from the cache so coming back from a profile shows the ranking
    // right away instead of a loading state.
    const cached = peekProcessResults(process.id);
    return cached ? { id: process.id, entries: cached.entries } : null;
  });

  const processId = process.id;
  useEffect(() => {
    if (!evaluated || loaded?.id === processId) return;
    let cancelled = false;
    void getProcessResults(process).then((result) => {
      if (cancelled) return;
      setLoaded(
        result.ok && result.results
          ? { id: processId, entries: result.results.entries }
          : {
              id: processId,
              error: result.error ?? "No se pudieron cargar los resultados.",
            },
      );
    });
    return () => {
      cancelled = true;
    };
    // The process object is rebuilt on every refresh; its identity and the
    // completion flag are what actually decide whether to re-fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processId, evaluated]);

  const current = loaded?.id === processId ? loaded : null;
  const entries = current?.entries ?? null;
  const loadError = current?.error ?? null;
  const loading = evaluated && current === null;

  const sorted = useMemo(() => {
    if (!entries) return [];
    const next = [...entries];
    const factor = sortDir === "asc" ? 1 : -1;
    next.sort((a, b) => {
      if (sortKey === "name")
        return factor * compareText(a.full_name, b.full_name);
      if (sortKey === "rank") return factor * (a.rank - b.rank);
      return factor * (a[sortKey].rank - b[sortKey].rank);
    });
    return next;
  }, [entries, sortKey, sortDir]);
  const pagination = usePagination(sorted, `${sortKey}-${sortDir}`);

  /**
   * Bar widths only. The three engines live on different scales — BM25 has no
   * upper bound — so the raw numbers stay in the text and the bars show each
   * score's place inside this run.
   */
  const normalized = useMemo(() => {
    const base = entries ?? [];
    const byMetric = {} as Record<MetricKey, Map<number, number>>;
    for (const metric of METRICS) {
      const values = normalize(base.map((entry) => entry[metric.key].score));
      byMetric[metric.key] = new Map(
        base.map((entry, index) => [entry.cv_id, values[index] ?? 0]),
      );
    }
    return byMetric;
  }, [entries]);

  const onSort = (column: SortKey) => {
    if (column === sortKey) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
      return;
    }
    setSortKey(column);
    setSortDir("asc");
  };

  if (!evaluated) {
    return (
      <div className="space-y-4">
        <Card className="border-border bg-card p-6 shadow-none">
          <h2 className="text-foreground text-sm font-semibold">Resultados</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Cuando la evaluación termine verás aquí el resumen y el ranking de
            postulantes.
          </p>
          <EmptyResults
            title="Aún no hay resultados"
            description={
              process.status === "in_evaluation"
                ? "La evaluación está en curso. Te avisaremos por correo en cuanto termine."
                : "Asocia pauta y Excel en Pauta y CVs, y pulsa Evaluar."
            }
          />
        </Card>
      </div>
    );
  }

  const engineRanking = (
    <>
      {loading ? (
        <Card className="border-border bg-card p-6 shadow-none">
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando resultados…
          </p>
        </Card>
      ) : loadError ? (
        <Card className="border-border bg-card p-6 shadow-none">
          <p className="text-error text-sm">{loadError}</p>
        </Card>
      ) : sorted.length === 0 ? (
        <Card className="border-border bg-card p-6 shadow-none">
          <EmptyResults
            title="La evaluación no arrojó postulantes"
            description="El proceso terminó, pero el ranking llegó vacío."
          />
        </Card>
      ) : (
        <SectionCard
          icon={ListOrdered}
          title="Ranking de postulantes generado por el motor de evaluación"
          description="Ranking generado por el motor de evaluación a partir de la pauta y las postulaciones asociadas. Cada criterio muestra su puntaje real y, en gris, la posición que le asignó. La barra indica dónde queda ese puntaje dentro de este proceso."
        >
          <ResultsRankingTable
            process={process}
            pagination={pagination}
            normalized={normalized}
            sortKey={sortKey}
            sortDir={sortDir}
            onSort={onSort}
          />
        </SectionCard>
      )}
    </>
  );

  // The pauta ranking leads: it is the one reviewers check first, and the
  // engine ranking sits beside it for contrast. Panels stay mounted so each
  // table keeps its sort, page and expanded rows across tab switches.
  return (
    <Tabs defaultValue="pauta" className="gap-4">
      <TabsList>
        <TabsTrigger value="pauta" className="gap-1.5">
          <ClipboardCheck className="h-3.5 w-3.5" />
          Según evaluación de la pauta
        </TabsTrigger>
        <TabsTrigger value="motor" className="gap-1.5">
          <ListOrdered className="h-3.5 w-3.5" />
          Según el motor de evaluación
        </TabsTrigger>
      </TabsList>
      <TabsContent value="pauta" keepMounted>
        <GuidelineScoresPanel process={process} />
      </TabsContent>
      <TabsContent value="motor" keepMounted>
        {engineRanking}
      </TabsContent>
    </Tabs>
  );
}
