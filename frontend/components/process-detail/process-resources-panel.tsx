"use client";

import type { ColumnsCheckState } from "@/lib/applicants-columns";
import type { EvaluationProcess } from "@/lib/api";
import { ApplicationsCard } from "./applications-card";
import { GuidelineCard } from "./guideline-card";

export function ProcessResourcesPanel({
  process,
  canEdit,
  onUpdated,
  onStagingChange,
  isAdmin = false,
  section = "all",
}: {
  process: EvaluationProcess;
  canEdit: boolean;
  onUpdated: (p: EvaluationProcess) => void;
  /**
   * In-memory File when staged; null when cleared / absent. The second
   * argument is how many applicants this file holds, counted here and handed
   * to the backend on evaluate so both figures come from the same parse —
   * null while the count is still running or if parsing failed.
   */
  onStagingChange?: (
    file: File | null,
    applicantCount: number | null,
    columns?: ColumnsCheckState,
  ) => void;
  /**
   * Which route section (admin vs evaluador) this panel is mounted under.
   * Comes from the page itself, not from `process.my_access`: `my_access`
   * reflects ownership of this process, not the viewer's role — an admin
   * viewing a process they created gets `my_access === "owner"`, which
   * would otherwise wrongly route "Crear pauta" to the evaluador section.
   */
  isAdmin?: boolean;
  /**
   * Which of the two cards to show. The other one stays mounted but hidden so
   * the staged-file state (loaded once from the browser store) survives the
   * stepper moving between steps.
   */
  section?: "guideline" | "applications" | "all";
}) {
  const evaluated = Boolean(process.cvs_url);

  const showGuideline = section === "all" || section === "guideline";
  const showApplications = section === "all" || section === "applications";

  return (
    <div className="space-y-4">
      {evaluated && section === "all" ? (
        <p className="text-muted-foreground text-sm">
          Evaluación finalizada. La pauta y el Excel de postulaciones quedan
          fijos en este proceso.
        </p>
      ) : !canEdit && !evaluated ? (
        <p className="text-muted-foreground text-sm">
          Tienes acceso de solo lectura. No puedes asociar pauta ni subir CVs.
        </p>
      ) : null}

      <GuidelineCard
        process={process}
        canEdit={canEdit}
        evaluated={evaluated}
        onUpdated={onUpdated}
        isAdmin={isAdmin}
        hidden={!showGuideline}
      />

      <ApplicationsCard
        process={process}
        canEdit={canEdit}
        evaluated={evaluated}
        onStagingChange={onStagingChange}
        hidden={!showApplications}
      />
    </div>
  );
}
