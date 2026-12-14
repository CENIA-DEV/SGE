"use client";

import { Mail, TriangleAlert } from "lucide-react";
import type { EvaluationProcess } from "@/lib/api";
import { formatDateTime } from "@/lib/session";
import { ProcessAlert } from "./process-alert";

/** Banners for a run in flight or a run that ended without results. */
export function EvaluationStatusAlerts({
  process,
  evaluating,
  evaluationError,
  canEdit,
}: {
  process: EvaluationProcess;
  evaluating: boolean;
  evaluationError: string | null;
  canEdit: boolean;
}) {
  return (
    <>
      {evaluating ? (
        <ProcessAlert icon={Mail} tone="primary" className="mb-4">
          <p>
            Estamos evaluando las postulaciones. Te enviaremos un correo en
            cuanto los resultados estén listos; mientras tanto, algunas acciones
            quedan deshabilitadas.
          </p>
          <p className="text-primary/80 text-xs">
            Esta página no se actualiza sola. Usa «Comprobar resultados» para
            cargarlos
            {process.evaluation_started_at
              ? ` · en curso desde ${formatDateTime(process.evaluation_started_at)}`
              : ""}
            .
          </p>
        </ProcessAlert>
      ) : null}

      {!evaluating && evaluationError ? (
        <ProcessAlert
          icon={TriangleAlert}
          tone="error"
          title="La evaluación no pudo completarse."
          className="mb-4"
        >
          <p className="text-destructive/80 text-xs">{evaluationError}</p>
          {canEdit ? (
            <p className="text-destructive/80 text-xs">
              La pauta y el Excel siguen asociados: puedes volver a lanzarla sin
              cargar el archivo de nuevo.
            </p>
          ) : null}
        </ProcessAlert>
      ) : null}
    </>
  );
}
