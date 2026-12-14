"use client";

import Link from "next/link";
import { ExternalLink, History, Trash2 } from "lucide-react";
import type { CurrentUser, EvaluationProcess } from "@/lib/api";
import { formatDateTime, withSelfSuffix } from "@/lib/session";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/status-badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export type GuidelineMeta = {
  createdAt: string;
  updatedAt: string;
  createdById: string | null;
  createdByName: string | null;
  evaluationProcessCount: number;
  usedForEvaluation: boolean;
  hasSystemVersion: boolean;
  canEdit: boolean;
  canDelete: boolean;
};

export function GuidelineMetaCard({
  meta,
  me,
  hasProcesses,
  loadingProcesses,
  processes,
  processHref,
  canManage,
  isNew,
  openSystemVersion,
  setDeleteOpen,
}: {
  meta: GuidelineMeta;
  me: CurrentUser | null;
  hasProcesses: boolean;
  loadingProcesses: boolean;
  processes: EvaluationProcess[];
  processHref: (id: string) => string;
  canManage: boolean;
  isNew: boolean;
  openSystemVersion: () => Promise<void>;
  setDeleteOpen: (open: boolean) => void;
}) {
  return (
    <Card className="border-border bg-card space-y-3 p-6 shadow-none">
      <p className="text-muted-foreground text-sm">
        Creada por{" "}
        <span className="text-foreground font-medium">
          {meta.createdByName
            ? withSelfSuffix(meta.createdByName, meta.createdById, me?.id)
            : "Plantilla del sistema"}
        </span>{" "}
        · Creada el {formatDateTime(meta.createdAt)} · Última modificación:{" "}
        {formatDateTime(meta.updatedAt)}
      </p>

      {hasProcesses ? (
        <div className="space-y-2">
          <p className="text-foreground text-sm font-medium">
            Procesos que usan esta pauta
          </p>
          {loadingProcesses ? (
            <p className="text-muted-foreground text-sm">Cargando…</p>
          ) : (
            <ul className="space-y-1.5">
              {processes.map((p) => (
                <li key={p.id}>
                  <Link
                    href={processHref(p.id)}
                    className="border-border bg-surface hover:border-primary/40 flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                  >
                    <span className="min-w-0 truncate">
                      <span className="text-muted-foreground">{p.code}</span> —{" "}
                      <span className="text-foreground">{p.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <StatusBadge status={p.status} />
                      <ExternalLink className="text-muted-foreground h-3.5 w-3.5" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {canManage || meta.hasSystemVersion ? (
        <div className="border-border flex flex-wrap items-center gap-2 border-t pt-3">
          {meta.hasSystemVersion ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => void openSystemVersion()}
            >
              <History className="h-3.5 w-3.5" />
              Ver pauta original del sistema
            </Button>
          ) : null}
          {canManage ? (
            <>
              <TooltipProvider delay={300}>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:bg-destructive/10 gap-1.5"
                        disabled={isNew || !meta.canDelete}
                        onClick={() => setDeleteOpen(true)}
                      />
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar pauta
                  </TooltipTrigger>
                  <TooltipContent>Eliminar pauta</TooltipContent>
                </Tooltip>
              </TooltipProvider>
              {hasProcesses ? (
                <Badge variant="outline" className="text-[11px]">
                  Con procesos asociados
                </Badge>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
