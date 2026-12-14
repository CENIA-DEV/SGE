import { ClipboardList, FileSpreadsheet, Gauge, UserRound } from "lucide-react";
import type { EvaluationProcess } from "@/lib/api";
import type { ColumnsCheckState } from "@/lib/applicants-columns";
import type { ProcessStep, StepKey } from "./process-stepper";

/** The four steps of the process page, with their hint and state. */
export function buildProcessSteps({
  process,
  activeStep,
  hasProfile,
  hasApplications,
  stagedColumns,
  isEvaluated,
  busy,
  evaluationError,
  canEvaluate,
}: {
  process: EvaluationProcess;
  activeStep: StepKey;
  hasProfile: boolean;
  hasApplications: boolean;
  /** Column check of the Excel staged in this browser; null if none. */
  stagedColumns: ColumnsCheckState | null;
  isEvaluated: boolean;
  busy: boolean;
  evaluationError: string | null;
  canEvaluate: boolean;
}): ProcessStep[] {
  const steps: ProcessStep[] = [
    {
      key: "perfil",
      label: "Perfil del cargo",
      hint: hasProfile ? "Definido" : "Pendiente",
      icon: UserRound,
      state: hasProfile
        ? "done"
        : activeStep === "perfil"
          ? "current"
          : "pending",
    },
    {
      key: "pauta",
      label: "Pauta de evaluación",
      hint: process.guideline_id
        ? (process.guideline?.name ?? "Asociada")
        : "Sin asociar",
      icon: ClipboardList,
      state: process.guideline_id
        ? "done"
        : activeStep === "pauta"
          ? "current"
          : "pending",
    },
    {
      key: "postulaciones",
      label: "Postulaciones",
      hint: isEvaluated
        ? `${process.applicant_count} postulantes`
        : stagedColumns === "failed"
          ? "Excel no válido"
          : stagedColumns === "checking"
            ? "Verificando Excel…"
            : hasApplications
              ? "Excel listo"
              : "Sin cargar",
      icon: FileSpreadsheet,
      state:
        hasApplications &&
        stagedColumns !== "failed" &&
        stagedColumns !== "checking"
          ? "done"
          : activeStep === "postulaciones"
            ? "current"
            : "pending",
    },
    {
      key: "evaluacion",
      label: "Evaluación",
      hint: busy
        ? "En curso…"
        : !isEvaluated && stagedColumns === "failed"
          ? "Corrige el Excel de postulaciones"
          : isEvaluated
            ? "Resultados disponibles"
            : evaluationError
              ? "Falló, puedes reintentar"
              : canEvaluate
                ? "Lista para iniciar"
                : "Completa los pasos previos",
      icon: Gauge,
      // An Excel the pipeline cannot read keeps the user on its step.
      disabled:
        !isEvaluated &&
        !busy &&
        (stagedColumns === "failed" || stagedColumns === "checking"),
      state: isEvaluated
        ? "done"
        : busy
          ? "running"
          : activeStep === "evaluacion"
            ? "current"
            : canEvaluate
              ? "pending"
              : "locked",
    },
  ];
  return steps;
}
