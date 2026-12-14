"use client";

import { Fragment, type ReactNode } from "react";
import { Download } from "lucide-react";
import type { CurrentUser, EvaluationProcess } from "@/lib/api";
import { formatDateTime } from "@/lib/session";
import { SortableHead, type SortDir } from "@/components/directory";
import { CreatedByLink } from "@/components/created-by-link";
import { EvaluatorProcessCard } from "@/components/evaluator-process-card";
import { StatusBadge } from "@/components/status-badge";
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
import { toast } from "sonner";
import {
  SORT_DIRECTION_LABEL,
  type ProcessSection,
  type SortKey,
} from "@/components/processes-directory-helpers";

export function SectionHeading({
  title,
  count,
}: {
  title: string;
  count: number;
}) {
  return (
    <div className="flex items-center gap-3">
      <h2 className="text-foreground shrink-0 text-sm font-semibold tracking-tight">
        {title}
      </h2>
      <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
        {count}
      </span>
      <div className="border-border h-px min-w-8 flex-1 border-t" />
    </div>
  );
}

export function ProcessCardGrid({
  processes,
  detailHref,
  evaluatingProcessId,
}: {
  processes: EvaluationProcess[];
  detailHref: (id: string) => string;
  evaluatingProcessId?: string | null;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {processes.map((p) => (
        <EvaluatorProcessCard
          key={p.id}
          href={detailHref(p.id)}
          code={p.code}
          title={p.name}
          description={p.required_profile}
          status={p.status}
          createdAt={p.created_at}
          applicantCount={p.applicant_count}
          evaluating={evaluatingProcessId === p.id}
        />
      ))}
    </div>
  );
}

export function ProcessesTableView({
  filtered,
  groupSections,
  variant,
  sortKey,
  sortDir,
  onSort,
  evaluatingProcessId,
  openProcess,
  openCreatedBy,
  me,
}: {
  filtered: EvaluationProcess[];
  groupSections: ProcessSection[] | null;
  variant: "me" | "admin";
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (column: SortKey) => void;
  evaluatingProcessId: string | null;
  openProcess: (id: string) => void;
  openCreatedBy: (createdById: string) => Promise<void>;
  me: CurrentUser | null;
}) {
  const renderTableRows = (rows: EvaluationProcess[]): ReactNode =>
    rows.map((p) => (
      <TableRow
        key={p.id}
        className="hover:bg-accent/50 cursor-pointer"
        onClick={() => openProcess(p.id)}
      >
        <TableCell className="text-muted-foreground text-xs">
          {p.code}
        </TableCell>
        <TableCell className="text-foreground text-sm font-medium">
          {p.name}
        </TableCell>
        <TableCell>
          <StatusBadge
            status={p.status}
            evaluating={evaluatingProcessId === p.id}
          />
        </TableCell>
        <TableCell
          className="text-muted-foreground hidden text-sm md:table-cell"
          onClick={(e) => e.stopPropagation()}
        >
          <CreatedByLink
            name={p.created_by_name}
            id={p.created_by_id}
            onOpen={openCreatedBy}
            currentUserId={me?.id}
          />
        </TableCell>
        <TableCell className="text-muted-foreground hidden text-sm whitespace-nowrap sm:table-cell">
          {formatDateTime(p.created_at)}
        </TableCell>
        {variant === "admin" ? (
          <TableCell
            className="text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              variant="ghost"
              size="sm"
              className="gap-1"
              disabled={!p.results}
              onClick={() =>
                toast.message("Descargar acta", {
                  description: p.results
                    ? `Acta de ${p.code}`
                    : `Acta de ${p.code} (aún sin resultados).`,
                })
              }
            >
              Acta <Download className="h-3.5 w-3.5" />
            </Button>
          </TableCell>
        ) : null}
      </TableRow>
    ));

  const colSpan = variant === "admin" ? 6 : 5;

  const tableHeader = (
    <TableHeader>
      <TableRow className="bg-muted/50">
        <SortableHead
          label="Código"
          column="code"
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={onSort}
          directionLabels={SORT_DIRECTION_LABEL}
        />
        <SortableHead
          label="Proceso"
          column="name"
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={onSort}
          directionLabels={SORT_DIRECTION_LABEL}
        />
        <SortableHead
          label="Estado"
          column="status"
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={onSort}
          directionLabels={SORT_DIRECTION_LABEL}
        />
        <SortableHead
          label="Creado por"
          column="created_by"
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={onSort}
          directionLabels={SORT_DIRECTION_LABEL}
          className="hidden md:table-cell"
        />
        <SortableHead
          label="Creado"
          column="created_at"
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={onSort}
          directionLabels={SORT_DIRECTION_LABEL}
          className="hidden sm:table-cell"
        />
        {variant === "admin" ? (
          <TableHead className="text-right">Resultados</TableHead>
        ) : null}
      </TableRow>
    </TableHeader>
  );
  return (
    <Card className="border-border bg-card overflow-hidden p-0 shadow-none">
      <TooltipProvider delay={400}>
        <Table>
          {tableHeader}
          <TableBody>
            {groupSections
              ? groupSections.map((section) => (
                  <Fragment key={section.id}>
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableCell
                        colSpan={colSpan}
                        className="text-foreground py-2.5 text-xs font-semibold tracking-wide uppercase"
                      >
                        {section.title} ({section.processes.length})
                      </TableCell>
                    </TableRow>
                    {section.processes.length > 0 ? (
                      renderTableRows(section.processes)
                    ) : (
                      <TableRow>
                        <TableCell
                          colSpan={colSpan}
                          className="text-muted-foreground text-sm"
                        >
                          No hay procesos en este grupo con estos filtros.
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                ))
              : renderTableRows(filtered)}
          </TableBody>
        </Table>
      </TooltipProvider>
    </Card>
  );
}
