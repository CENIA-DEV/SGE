"use client";

import type { EvaluationProcess, EvaluationResultEntry } from "@/lib/api";
import {
  FUSION_METRIC,
  METRICS,
  type MetricKey,
} from "@/lib/evaluation-metrics";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SortableHead } from "@/components/directory/sortable-head";
import type { SortDir } from "@/components/directory/types";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ExplainApplicantButton } from "./explain-applicant-button";
import { MetricHelp, ScoreCell } from "./results-primitives";
import { TablePagination, type usePagination } from "./table-pagination";
import { ViewProfileLink } from "./view-profile-link";

export type SortKey = "rank" | "name" | MetricKey;

const SORT_LABELS: Record<SortKey, Record<SortDir, string>> = {
  rank: { asc: "mejor primero", desc: "peor primero" },
  name: { asc: "A-Z", desc: "Z-A" },
  lexical: { asc: "mejor primero", desc: "peor primero" },
  semantic: { asc: "mejor primero", desc: "peor primero" },
  coverage: { asc: "mejor primero", desc: "peor primero" },
};

/** The engine ranking table, with sortable headers and pagination. */
export function ResultsRankingTable({
  process,
  pagination,
  normalized,
  sortKey,
  sortDir,
  onSort,
}: {
  process: EvaluationProcess;
  pagination: ReturnType<typeof usePagination<EvaluationResultEntry>>;
  normalized: Record<MetricKey, Map<number, number>>;
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (column: SortKey) => void;
}) {
  return (
    <TooltipProvider delay={200}>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableHead
                label="#"
                column="rank"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={onSort}
                directionLabels={SORT_LABELS}
                className="w-10"
                compact
              />
              <SortableHead
                label="Postulante"
                column="name"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={onSort}
                directionLabels={SORT_LABELS}
                compact
              />
              {METRICS.map((metric) => (
                <SortableHead
                  key={metric.key}
                  label={metric.label}
                  column={metric.key}
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                  directionLabels={SORT_LABELS}
                  compact
                  adornment={
                    <MetricHelp
                      label={metric.label}
                      what={metric.what}
                      scale={metric.scale}
                    />
                  }
                />
              ))}
              <TableHead className="w-24 px-1.5 text-right text-xs whitespace-normal">
                {/* Wraps to two lines so the widest header doesn't set
                          the table width. */}
                <span className="inline-flex items-center justify-end leading-tight">
                  {FUSION_METRIC.label}
                  <MetricHelp
                    label={FUSION_METRIC.label}
                    what={FUSION_METRIC.what}
                    scale={FUSION_METRIC.scale}
                  />
                </span>
              </TableHead>
              <TableHead>
                <span className="sr-only">Acciones</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.pageItems.map((entry) => (
              <TableRow key={entry.cv_id}>
                <TableCell className="text-muted-foreground tabular-nums">
                  {entry.rank}
                </TableCell>
                <TableCell className="text-foreground min-w-[8rem] font-medium whitespace-normal">
                  {entry.full_name}
                </TableCell>
                {METRICS.map((metric) => (
                  <TableCell key={metric.key}>
                    <ScoreCell
                      text={metric.format(entry[metric.key].score)}
                      fill={normalized[metric.key].get(entry.cv_id) ?? 0}
                      color={metric.color}
                      rank={entry[metric.key].rank}
                    />
                  </TableCell>
                ))}
                <TableCell className="text-foreground text-right font-semibold tabular-nums">
                  {FUSION_METRIC.format(entry.fusion_score)}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1.5">
                    <ExplainApplicantButton
                      process={process}
                      cvId={entry.cv_id}
                      fullName={entry.full_name}
                    />
                    <ViewProfileLink cvId={entry.cv_id} />
                  </div>
                </TableCell>
              </TableRow>
            ))}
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
  );
}
