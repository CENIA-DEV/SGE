"use client";

import {
  Check,
  Gauge,
  Info,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import type { EvaluationProcess } from "@/lib/api";
import type { ColumnsCheckState } from "@/lib/applicants-columns";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ProcessAlert } from "./process-alert";
import { SectionHeading } from "./section-heading";
import type { ProcessStep, StepKey } from "./process-stepper";

/**
 * The evaluation step before a run: a summary of each prerequisite and the
 * button that launches (or retries) the evaluation.
 */
export function EvaluationLaunchCard({
  process,
  steps,
  hasProfile,
  stagedFile,
  stagedCount,
  stagedColumns,
  inputsLocked,
  canEdit,
  canEvaluate,
  starting,
  busy,
  evaluationError,
  checkingResults,
  onSelectStep: setActiveStep,
  onStart: startEvaluation,
  onCheckResults: checkResults,
}: {
  process: EvaluationProcess;
  steps: ProcessStep[];
  hasProfile: boolean;
  stagedFile: File | null;
  stagedCount: number | null;
  stagedColumns: ColumnsCheckState;
  inputsLocked: boolean;
  canEdit: boolean;
  canEvaluate: boolean;
  starting: boolean;
  busy: boolean;
  evaluationError: string | null;
  checkingResults: boolean;
  onSelectStep: (key: StepKey) => void;
  onStart: () => Promise<void>;
  onCheckResults: () => Promise<void>;
}) {
  // What each prerequisite holds right now, summarised for the accordion on
  // the evaluation step so the three previous steps can be checked without
  // navigating away from the launch button.
  const stagedFileName = stagedFile?.name ?? null;
  const storedFileName = process.cvs_url
    ? (process.cvs_url.split("/").pop() ?? null)
    : null;
  const stepSummaries: Record<StepKey, React.ReactNode> = {
    perfil: hasProfile ? (
      <p className="text-muted-foreground max-h-40 overflow-y-auto text-sm leading-relaxed whitespace-pre-wrap">
        {process.required_profile}
      </p>
    ) : (
      <p className="text-muted-foreground text-sm">
        Sin perfil definido. El análisis curricular compara cada postulación con
        este texto, así que es obligatorio.
      </p>
    ),
    pauta: process.guideline ? (
      <div className="space-y-1 text-sm">
        <p className="text-foreground font-medium">{process.guideline.name}</p>
        <p className="text-muted-foreground text-xs">
          Puntaje máximo: {process.guideline.score}
          {process.guideline.created_by_name
            ? ` · Creada por ${process.guideline.created_by_name}`
            : ""}
        </p>
      </div>
    ) : (
      <p className="text-muted-foreground text-sm">
        Sin pauta asociada. Elige una existente o genera una nueva en el paso
        anterior.
      </p>
    ),
    postulaciones:
      stagedFileName || storedFileName ? (
        <div className="space-y-1 text-sm">
          <p className="text-foreground font-medium break-all">
            {stagedFileName ?? storedFileName}
          </p>
          {stagedFileName && stagedColumns === "failed" ? (
            <p className="text-destructive text-xs font-medium">
              El motor no puede procesar este Excel. Corrígelo antes de evaluar.
            </p>
          ) : null}
          <p className="text-muted-foreground text-xs">
            {stagedCount !== null
              ? `${stagedCount} postulantes · pendiente de evaluar`
              : stagedFileName
                ? "Contando postulantes…"
                : `${process.applicant_count} postulantes · ya almacenado`}
          </p>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          Sin Excel cargado. Sube el .xls descargado directamente desde el
          portal en el paso anterior.
        </p>
      ),
    evaluacion: null,
  };

  return (
    <Card className="border-border bg-card p-6 shadow-none">
      <SectionHeading
        icon={Gauge}
        title="Iniciar evaluación"
        subtitle="Revisa el resumen de cada paso antes de lanzar el análisis."
      />

      <Accordion multiple className="space-y-2">
        {steps.slice(0, 3).map((step) => (
          <AccordionItem
            key={step.key}
            value={step.key}
            className="border-border bg-surface overflow-hidden rounded-lg border"
          >
            <AccordionTrigger className="hover:bg-muted/40 px-3 py-2.5">
              <span className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                    step.state === "done"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {step.state === "done" ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  ) : (
                    <step.icon className="h-3.5 w-3.5" />
                  )}
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="text-foreground block text-sm font-medium">
                    {step.label}
                  </span>
                  <span className="text-muted-foreground block truncate text-xs">
                    {step.hint}
                  </span>
                </span>
              </span>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 px-3 pt-1 pb-3">
              {stepSummaries[step.key]}
              {!inputsLocked ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveStep(step.key)}
                >
                  {step.state === "done" ? "Revisar" : "Completar"}
                </Button>
              ) : null}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      <ProcessAlert icon={Info} tone="info" className="mt-4 text-xs">
        <p className="font-semibold">
          Al evaluar, el perfil, la pauta y el Excel quedan fijos y no se pueden
          modificar. Te avisaremos por correo cuando los resultados estén
          listos.
        </p>
      </ProcessAlert>

      {canEdit ? (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button
              type="button"
              className="gap-2"
              disabled={!canEvaluate}
              onClick={() => void startEvaluation()}
            >
              {starting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : evaluationError ? (
                <RotateCcw className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {starting
                ? "Iniciando…"
                : evaluationError
                  ? "Reintentar evaluación"
                  : "Evaluar"}
            </Button>
            {busy ? (
              <Button
                type="button"
                variant="outline"
                className="gap-2"
                disabled={checkingResults}
                onClick={() => void checkResults()}
              >
                {checkingResults ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Comprobar resultados
              </Button>
            ) : null}
          </div>
        </>
      ) : (
        <p className="text-muted-foreground mt-5 text-sm">
          Tienes acceso de solo lectura: no puedes iniciar la evaluación.
        </p>
      )}
    </Card>
  );
}
