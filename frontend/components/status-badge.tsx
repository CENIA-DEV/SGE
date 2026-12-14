"use client";

import { Badge } from "@/components/ui/badge";
import { processStatusLabel } from "@/components/process-filters";

/** States with gob.cl tokens (success / info / warning / error / primary) */
const map: Record<string, string> = {
  "En evaluación": "bg-primary/10 text-primary border-primary/25",
  "Listo para evaluar":
    "bg-info-muted text-[var(--gob-info-darken-2,#1976d2)] border-[var(--gob-info-base)]/30",
  "En revisión":
    "bg-warning-muted text-[var(--gob-advertencia-darken-2,#e64a19)] border-[var(--gob-advertencia-base)]/30",
  Publicado:
    "bg-success-muted text-success-foreground border-[var(--gob-exito-base)]/30",
  "Evaluación finalizada":
    "bg-success-muted text-success-foreground border-[var(--gob-exito-base)]/30",
  Finalizado: "bg-muted text-muted-foreground border-border",
  Archivado: "bg-muted text-muted-foreground border-border",
  Borrador: "bg-muted text-muted-foreground border-border",
  Nuevo:
    "bg-info-muted text-[var(--gob-info-darken-2,#1976d2)] border-[var(--gob-info-base)]/30",
  Preseleccionado: "bg-primary/10 text-primary border-primary/25",
  Aprobado:
    "bg-success-muted text-success-foreground border-[var(--gob-exito-base)]/30",
  Descartado:
    "bg-error-muted text-[var(--gob-error-darken-2,#d32f2f)] border-[var(--gob-error-base)]/30",
  Activo:
    "bg-success-muted text-success-foreground border-[var(--gob-exito-base)]/30",
  Pendiente:
    "bg-warning-muted text-[var(--gob-advertencia-darken-2,#e64a19)] border-[var(--gob-advertencia-base)]/30",
  Inactivo: "bg-muted text-muted-foreground border-border",
};

export function StatusBadge({
  status,
  evaluating = false,
}: {
  status: string;
  /** Forces the "En evaluación" look with a pulsing halo, even if `status` hasn't caught up yet. */
  evaluating?: boolean;
}) {
  // A pipeline run outlives the tab that started it, so the halo is driven by
  // the persisted status too — not only by `evaluating`, which just covers the
  // moment before the server has answered.
  const running = evaluating || status === "in_evaluation";
  const label = running ? "En evaluación" : processStatusLabel(status);
  return (
    <Badge
      variant="outline"
      className={`rounded font-medium ${map[label] ?? "bg-muted text-muted-foreground"} ${
        running ? "gob-halo" : ""
      }`}
    >
      <span
        className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-current ${running ? "animate-pulse" : "opacity-70"}`}
      />
      {label}
    </Badge>
  );
}
