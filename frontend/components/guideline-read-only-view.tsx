"use client";

import { type GuidelineDetail } from "@/lib/api";
import {
  factorMaxScore,
  formatPoints,
  subfactorMaxScore,
} from "@/lib/guideline-draft";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/session";

/** Read-only rendering of a guideline's factors/subfactors/criteria, shared
 * between the process-detail view dialog and the "system version" preview
 * in the guideline editor. */
export function GuidelineReadOnlyView({ detail }: { detail: GuidelineDetail }) {
  return (
    <div className="border-border bg-card space-y-5 rounded-lg border p-6 shadow-sm">
      <div className="border-border space-y-1 border-b pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-foreground text-lg font-semibold tracking-tight">
            {detail.name}
          </h2>
          {detail.used_for_evaluation ? (
            <Badge variant="outline" className="text-[11px]">
              Ya se usó para evaluar
            </Badge>
          ) : null}
        </div>
        <p className="text-muted-foreground text-sm">
          {detail.created_by_name
            ? `Creada por ${detail.created_by_name}`
            : "Plantilla del sistema"}
        </p>
        <p className="text-muted-foreground text-xs">
          Creada el {formatDateTime(detail.created_at)} · Última modificación:{" "}
          {formatDateTime(detail.updated_at)}
        </p>
      </div>

      {detail.factors.map((factor, factorIndex) => (
        <div key={factor.id} className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-foreground min-w-0 text-sm font-semibold break-words">
              {factorIndex + 1}. {factor.factor}
            </h3>
            <Badge variant="outline" className="text-[11px]">
              Máx. {formatPoints(factorMaxScore(factor))} · mín.{" "}
              {formatPoints(factor.puntaje_minimo_aprobacion)}
            </Badge>
          </div>

          <div className="space-y-3 pl-3">
            {factor.subfactors.map((subfactor, subfactorIndex) => (
              <div key={subfactor.id} className="space-y-2">
                <p className="text-foreground text-sm font-medium break-words">
                  {factorIndex + 1}.{subfactorIndex + 1} {subfactor.subfactor}{" "}
                  <span className="text-muted-foreground font-normal">
                    · máx. {formatPoints(subfactorMaxScore(subfactor))}
                  </span>
                </p>
                <ul className="space-y-2 pl-3">
                  {subfactor.criteria.map((criterion) => (
                    <li
                      key={criterion.id}
                      className="border-border bg-surface flex items-start justify-between gap-3 rounded-md border px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-foreground text-sm font-medium break-words whitespace-pre-line">
                          {criterion.criterio}
                        </p>
                      </div>
                      <span className="text-primary shrink-0 text-sm font-semibold">
                        {formatPoints(criterion.puntaje)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
