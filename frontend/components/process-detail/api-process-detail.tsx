"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import {
  refreshEvaluationProcess,
  updateEvaluationProcess,
  type EvaluationProcess,
  type EvaluationProcessStatus,
} from "@/lib/api";
import type { ColumnsCheckState } from "@/lib/applicants-columns";
import { useEvaluationRun } from "@/components/evaluation-run-provider";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { DeleteProcessDialog } from "./delete-process-dialog";
import { EvaluationLaunchCard } from "./evaluation-launch-card";
import { EvaluationStatusAlerts } from "./evaluation-status-alerts";
import { JobInfoPanel } from "./job-info-panel";
import { ProcessBreadcrumb } from "./process-breadcrumb";
import { ProcessHeaderCard } from "./process-header-card";
import { ProcessInfoCard } from "./process-info-card";
import { ProcessResourcesPanel } from "./process-resources-panel";
import { ProcessResultsPanel } from "./process-results-panel";
import { ProcessAlert } from "./process-alert";
import { buildProcessSteps } from "./process-steps";
import { ResultsDownloadButton } from "./results-download-button";
import { StepNavigation } from "./step-navigation";
import { ProcessStepper, type StepKey } from "./process-stepper";

function canEditProcess(process: EvaluationProcess) {
  return process.my_access === "owner" || process.my_access === "admin";
}

function canDeleteProcess(process: EvaluationProcess) {
  return process.my_access === "owner" || process.my_access === "admin";
}

export function ApiProcessDetail({
  process,
  onUpdated,
  listHref = "/procesos",
  listLabel = "Procesos de evaluación",
  isAdmin = false,
}: {
  process: EvaluationProcess;
  onUpdated: (p: EvaluationProcess) => void;
  listHref?: string;
  listLabel?: string;
  isAdmin?: boolean;
}) {
  const {
    run,
    start: startRun,
    onFinished: onEvaluationFinished,
  } = useEvaluationRun();
  const canEdit = canEditProcess(process);
  const canDelete = canDeleteProcess(process);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [hasLocalFile, setHasLocalFile] = useState(false);
  /** False until the browser store has been read: `hasLocalFile` is not known yet. */
  const [stagingResolved, setStagingResolved] = useState(false);
  /** Set when a file staged in this browser is removed, the only local reason to go back to draft. */
  const [localFileDropped, setLocalFileDropped] = useState(false);
  const hasLocalFileRef = useRef(false);
  /** Status of the PATCH in flight, so a re-render does not send it twice. */
  const statusSyncRef = useRef<EvaluationProcessStatus | null>(null);
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  /** Applicants counted in the browser from `stagedFile`; sent on evaluate. */
  const [stagedCount, setStagedCount] = useState<number | null>(null);
  /** Column check of `stagedFile`; until it passes the run is held back. */
  const [stagedColumns, setStagedColumns] =
    useState<ColumnsCheckState>("unchecked");
  const [stagingClearSignal, setStagingClearSignal] = useState(0);
  const [checkingResults, setCheckingResults] = useState(false);
  const [activeStep, setActiveStep] = useState<StepKey>(() => {
    if (process.status === "completed" || process.results) return "evaluacion";
    if (!process.required_profile?.trim()) return "perfil";
    if (!process.guideline_id) return "pauta";
    if (!process.cvs_url) return "postulaciones";
    return "evaluacion";
  });

  const handleStagingChange = useCallback(
    (
      file: File | null,
      applicantCount: number | null,
      columns: ColumnsCheckState = "unchecked",
    ) => {
      setStagedFile(file);
      setStagedCount(applicantCount);
      setStagedColumns(columns);
      if (hasLocalFileRef.current && !file) setLocalFileDropped(true);
      if (file) setLocalFileDropped(false);
      hasLocalFileRef.current = Boolean(file);
      setHasLocalFile(Boolean(file));
      setStagingResolved(true);
    },
    [],
  );

  // Fires when a run is queued (from here or from another page): the staged
  // Excel has been handed to the pipeline, so drop it from the local staging.
  // The results tab is only opened once a run has actually produced them.
  useEffect(
    () =>
      onEvaluationFinished((updated) => {
        if (updated.id !== process.id) return;
        setStagedFile(null);
        setStagedCount(null);
        setStagedColumns("unchecked");
        hasLocalFileRef.current = false;
        setHasLocalFile(false);
        setStagingClearSignal((n) => n + 1);
        onUpdated(updated);
        if (updated.status === "completed") setActiveStep("evaluacion");
      }),
    [onEvaluationFinished, process.id, onUpdated],
  );

  // Completion now comes from the pipeline callback, not from the upload
  // finishing — `cvs_url` is set the moment a run starts, so it no longer
  // means "evaluated".
  const isEvaluated =
    process.status === "completed" || Boolean(process.results);
  const evaluating = process.status === "in_evaluation";
  // The provider's run only covers the upload that queues the pipeline.
  const starting = run?.processId === process.id;
  const otherEvaluating = run !== null && !starting;
  const evaluationError = process.evaluation_error;
  const hasProfile = Boolean(process.required_profile?.trim());
  // A failed run leaves the spreadsheet in GCS, so a retry needs no new file.
  const hasApplications = hasLocalFile || Boolean(process.cvs_url);
  // A staged Excel whose columns the pipeline cannot read (or not checked
  // yet) must not be evaluated: the run would fail in preprocessing.
  const applicationsBlocked =
    Boolean(stagedFile) &&
    (stagedColumns === "checking" || stagedColumns === "failed");
  const busy = evaluating || starting;
  const canEvaluate =
    canEdit &&
    !busy &&
    !otherEvaluating &&
    !isEvaluated &&
    Boolean(process.guideline_id) &&
    hasProfile &&
    hasApplications &&
    !applicationsBlocked;

  // Sync draft ↔ eval_ready (before evaluate). The Excel only lives in this
  // browser until a run uploads it, so its absence here says nothing about
  // other browsers: it may promote the status, but never demote it on its own.
  useEffect(() => {
    if (!canEdit || isEvaluated || busy || !stagingResolved) return;
    // Once a run has stored the spreadsheet the backend refuses to walk the
    // status back, and `eval_ready` is already the right state for a retry.
    if (process.cvs_url) return;
    if (process.status !== "draft" && process.status !== "eval_ready") return;

    let desired: EvaluationProcessStatus;
    if (!process.guideline_id) desired = "draft";
    else if (hasLocalFile) {
      // Not ready while its columns are unchecked or would fail the run.
      if (applicationsBlocked) return;
      desired = "eval_ready";
    } else if (localFileDropped) desired = "draft";
    else return;
    if (process.status === desired || statusSyncRef.current === desired) return;

    // Not cancelled on cleanup: the PATCH lands either way, so dropping its
    // response would leave the UI out of sync with the stored status.
    statusSyncRef.current = desired;
    void updateEvaluationProcess(process, { status: desired }).then(
      (result) => {
        if (statusSyncRef.current === desired) statusSyncRef.current = null;
        if (result.ok && result.process) onUpdated(result.process);
      },
    );
  }, [
    canEdit,
    isEvaluated,
    busy,
    stagingResolved,
    hasLocalFile,
    applicationsBlocked,
    localFileDropped,
    process,
    onUpdated,
  ]);

  const startEvaluation = async () => {
    if (!canEdit || busy || isEvaluated) return;
    if (!process.guideline_id) {
      toast.error("Asocia una pauta antes de evaluar.");
      setActiveStep("pauta");
      return;
    }
    if (!hasProfile) {
      toast.error("Completa el perfil requerido del cargo antes de evaluar.", {
        description: "El análisis curricular lo compara con cada postulación.",
      });
      setActiveStep("perfil");
      return;
    }
    if (!hasApplications) {
      toast.error("Carga un Excel de postulaciones antes de evaluar.");
      setActiveStep("postulaciones");
      return;
    }
    if (applicationsBlocked) {
      toast.error(
        stagedColumns === "failed"
          ? "El Excel de postulaciones no se puede procesar: corrígelo antes de evaluar."
          : "Espera a que termine la verificación del Excel.",
      );
      setActiveStep("postulaciones");
      return;
    }

    // No staged file on a retry — the spreadsheet the pipeline reads is
    // already in the bucket, so the backend re-runs with what it has.
    await startRun({ process, file: stagedFile, applicantCount: stagedCount });
  };

  const checkResults = async () => {
    if (checkingResults) return;
    setCheckingResults(true);
    const fresh = await refreshEvaluationProcess(process);
    setCheckingResults(false);

    if (!fresh) {
      toast.error("No se pudo comprobar el estado del proceso.");
      return;
    }
    onUpdated(fresh);

    if (fresh.status === "completed") {
      toast.success("Resultados listos.", {
        description: `${fresh.applicant_count} postulantes evaluados.`,
      });
      setActiveStep("evaluacion");
      return;
    }
    if (fresh.evaluation_error) {
      toast.error("La evaluación no pudo completarse.", {
        description: fresh.evaluation_error,
      });
      return;
    }
    toast.info("La evaluación sigue en curso.", {
      description: "Te avisaremos por correo en cuanto termine.",
    });
  };

  const steps = buildProcessSteps({
    process,
    activeStep,
    hasProfile,
    hasApplications,
    stagedColumns: stagedFile ? stagedColumns : null,
    isEvaluated,
    busy,
    evaluationError,
    canEvaluate,
  });

  // Steps 1-3 freeze the moment a run is queued: the pipeline already captured
  // the profile, the pauta and the spreadsheet it will read.
  const inputsLocked = isEvaluated || busy;

  const stepIndex = steps.findIndex((s) => s.key === activeStep);
  const previousStep = stepIndex > 0 ? steps[stepIndex - 1] : null;
  const nextStep =
    stepIndex >= 0 && stepIndex < steps.length - 1
      ? steps[stepIndex + 1]
      : null;

  return (
    <div>
      <ProcessBreadcrumb
        code={process.code}
        listHref={listHref}
        listLabel={listLabel}
      />

      <ProcessHeaderCard
        process={process}
        onUpdated={onUpdated}
        listHref={listHref}
        canEdit={canEdit}
        canDelete={canDelete}
        busy={busy}
        onRequestDelete={() => setDeleteOpen(true)}
      />

      <EvaluationStatusAlerts
        process={process}
        evaluating={evaluating}
        evaluationError={evaluationError}
        canEdit={canEdit}
      />

      {/* Narrow screens: the stepper leads, so the navigation stays on top
          and the process metadata drops to the end of the page. */}
      <Card className="border-border bg-card mb-4 p-2 shadow-none lg:hidden">
        <ProcessStepper
          steps={steps}
          active={activeStep}
          onSelect={setActiveStep}
          orientation="horizontal"
        />
      </Card>

      <div className="gob-grid items-start">
        <aside className="order-2 col-span-4 space-y-4 md:col-span-8 lg:sticky lg:top-6 lg:order-none lg:col-span-4">
          <ProcessInfoCard process={process} />

          <Card className="border-border bg-card hidden p-3 shadow-none lg:block">
            <p className="text-muted-foreground mb-2 px-2 text-xs font-medium tracking-wider uppercase">
              Pasos
            </p>
            <ProcessStepper
              steps={steps}
              active={activeStep}
              onSelect={setActiveStep}
            />
          </Card>
        </aside>

        <div className="order-1 col-span-4 md:col-span-8 lg:order-none lg:col-span-8">
          {inputsLocked && activeStep !== "evaluacion" ? (
            <ProcessAlert icon={Lock} className="mb-4 text-xs">
              {isEvaluated
                ? "La evaluación ya se ejecutó: los datos de este paso quedan fijos."
                : "Evaluación en curso: los datos de este paso quedan fijos hasta que termine."}
            </ProcessAlert>
          ) : null}

          <div hidden={activeStep !== "perfil"}>
            <JobInfoPanel
              process={process}
              canEdit={canEdit && !inputsLocked}
              onUpdated={onUpdated}
            />
          </div>

          <div
            hidden={activeStep !== "pauta" && activeStep !== "postulaciones"}
          >
            <ProcessResourcesPanel
              key={`${process.id}-${stagingClearSignal}`}
              process={process}
              section={activeStep === "pauta" ? "guideline" : "applications"}
              /* Frozen while evaluating: the run already captured pauta + Excel. */
              canEdit={canEdit && !isEvaluated && !busy}
              onUpdated={onUpdated}
              onStagingChange={handleStagingChange}
              isAdmin={isAdmin}
            />
          </div>

          <div hidden={activeStep !== "evaluacion"}>
            {isEvaluated ? (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <ResultsDownloadButton process={process} />
                </div>
                <ProcessResultsPanel process={process} />
              </div>
            ) : (
              <EvaluationLaunchCard
                process={process}
                steps={steps}
                hasProfile={hasProfile}
                stagedFile={stagedFile}
                stagedCount={stagedCount}
                stagedColumns={stagedColumns}
                inputsLocked={inputsLocked}
                canEdit={canEdit}
                canEvaluate={canEvaluate}
                starting={starting}
                busy={busy}
                evaluationError={evaluationError}
                checkingResults={checkingResults}
                onSelectStep={setActiveStep}
                onStart={startEvaluation}
                onCheckResults={checkResults}
              />
            )}
          </div>
          <StepNavigation
            previousStep={previousStep}
            nextStep={nextStep}
            stepIndex={stepIndex}
            stepCount={steps.length}
            nextBlocked={
              activeStep === "postulaciones" && applicationsBlocked
                ? stagedColumns === "failed"
                  ? "Corrige el Excel: el motor no puede procesarlo."
                  : "Verificando el Excel…"
                : null
            }
            onSelect={setActiveStep}
          />
        </div>
      </div>

      <DeleteProcessDialog
        process={process}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        canDelete={canDelete}
        listHref={listHref}
      />
    </div>
  );
}
