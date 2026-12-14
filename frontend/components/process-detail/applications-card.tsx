"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import {
  downloadProcessApplications,
  fetchProcessApplicationsBlob,
  type EvaluationProcess,
} from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { ColumnsCheckState } from "@/lib/applicants-columns";
import { APPLICANTS_ACCEPT, APPLICANTS_FORMAT_HINT } from "./constants";
import { SectionHeading } from "./section-heading";
import { SpreadsheetPreviewDialog } from "./spreadsheet-preview-dialog";
import { AssociatedFileRow, StagedFileRow } from "./application-file-rows";
import { useStagedApplicationFile } from "./use-staged-application-file";
import { ColumnsCheckDetails, EngineProblems } from "./columns-check-details";

/** The applications spreadsheet step: staged file, stored file and dropzone. */
export function ApplicationsCard({
  process,
  canEdit,
  evaluated,
  onStagingChange,
  hidden,
}: {
  process: EvaluationProcess;
  canEdit: boolean;
  evaluated: boolean;
  onStagingChange?: (
    file: File | null,
    applicantCount: number | null,
    columns?: ColumnsCheckState,
  ) => void;
  hidden: boolean;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    memoryFileRef,
    loadingStaging,
    savingStaging,
    localFileName,
    localCount,
    countingLocal,
    columnsCheck,
    validatingEngine,
    engineValidation,
    engineError,
    stageLocalFile,
    removeLocalFile,
  } = useStagedApplicationFile({
    processId: process.id,
    canEdit,
    onStagingChange,
  });
  const [dragging, setDragging] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<File | Blob | null>(null);
  const [previewName, setPreviewName] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const hasAssociatedFile = Boolean(process.cvs_url);
  const associatedFileName = process.cvs_url
    ? process.cvs_url.split("/").pop() || "postulaciones.xls"
    : null;

  const downloadAssociated = async () => {
    if (!hasAssociatedFile || downloading) return;
    setDownloading(true);
    try {
      const result = await downloadProcessApplications(process);
      if (!result.ok) {
        toast.error(result.error ?? "No se pudo descargar el Excel.");
        return;
      }
      toast.success("Descarga iniciada");
    } catch {
      toast.error("No se pudo descargar el Excel.");
    } finally {
      // Always clears the spinner, including on a network failure.
      setDownloading(false);
    }
  };

  const openLocalPreview = () => {
    const file = memoryFileRef.current;
    if (!file) {
      toast.error("No hay un archivo cargado para previsualizar.");
      return;
    }
    setPreviewName(file.name);
    setPreviewFile(file);
    setPreviewOpen(true);
  };

  const openAssociatedPreview = async () => {
    if (!hasAssociatedFile || loadingPreview) return;
    // The dialog opens first so a slow download shows its own spinner
    // instead of leaving the page looking frozen.
    setPreviewName(associatedFileName);
    setPreviewFile(null);
    setPreviewOpen(true);
    setLoadingPreview(true);
    try {
      const result = await fetchProcessApplicationsBlob(process);
      if (!result.ok || !result.blob) {
        toast.error(result.error ?? "No se pudo cargar la previsualización.");
        setPreviewOpen(false);
        return;
      }
      setPreviewName(result.fileName ?? associatedFileName);
      setPreviewFile(result.blob);
    } catch {
      toast.error("No se pudo cargar la previsualización.");
      setPreviewOpen(false);
    } finally {
      setLoadingPreview(false);
    }
  };

  return (
    <>
      <div hidden={hidden}>
        <Card className="border-border bg-card p-6 shadow-none">
          <SectionHeading
            icon={FileSpreadsheet}
            title="Excel / postulaciones"
            subtitle={
              evaluated
                ? "Excel utilizado en la evaluación"
                : "Solo se permite el archivo .xls descargado directamente desde el portal. Puedes quitarlo y cargar otro antes de evaluar."
            }
            action={
              localFileName ? (
                <span className="inline-flex items-center rounded-md border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold tracking-wide text-amber-800 uppercase dark:text-amber-200">
                  Pendiente de evaluar
                </span>
              ) : hasAssociatedFile ? (
                <span className="bg-primary/10 text-primary inline-flex items-center rounded-md border border-transparent px-2.5 py-1 text-xs font-semibold tracking-wide uppercase">
                  Asociada
                </span>
              ) : null
            }
          />

          <input
            ref={fileInputRef}
            type="file"
            accept={APPLICANTS_ACCEPT}
            className="hidden"
            disabled={!canEdit || savingStaging}
            onChange={(e: ChangeEvent<HTMLInputElement>) => {
              const file = e.target.files?.[0];
              if (file) void stageLocalFile(file);
              e.target.value = "";
            }}
          />

          {loadingStaging || savingStaging ? (
            <div className="border-border bg-surface flex items-center gap-3 rounded-lg border p-4">
              <Loader2 className="text-primary h-4 w-4 animate-spin" />
              <p className="text-muted-foreground text-sm">
                {savingStaging ? "Guardando archivo…" : "Cargando archivo…"}
              </p>
            </div>
          ) : localFileName || hasAssociatedFile ? (
            <div className="space-y-3">
              {localFileName ? (
                <StagedFileRow
                  localFileName={localFileName}
                  countingLocal={countingLocal}
                  localCount={localCount}
                  columnsCheck={columnsCheck}
                  validatingEngine={validatingEngine}
                  engineValidation={engineValidation}
                  engineError={engineError}
                  canEdit={canEdit}
                  onPreview={openLocalPreview}
                  onReplace={() => fileInputRef.current?.click()}
                  onRemove={removeLocalFile}
                />
              ) : null}

              {localFileName && engineValidation && !engineValidation.valid ? (
                <EngineProblems validation={engineValidation} />
              ) : null}

              {localFileName && columnsCheck ? (
                <ColumnsCheckDetails
                  key={localFileName}
                  check={columnsCheck}
                  engineValid={engineValidation?.valid === true}
                />
              ) : null}

              {hasAssociatedFile && !localFileName ? (
                <AssociatedFileRow
                  process={process}
                  associatedFileName={associatedFileName}
                  downloading={downloading}
                  loadingPreview={loadingPreview}
                  onDownload={downloadAssociated}
                  onPreview={openAssociatedPreview}
                />
              ) : null}

              {canEdit && !localFileName ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {hasAssociatedFile
                    ? "Cargar otro Excel para nueva evaluación"
                    : "Elegir archivo"}
                </Button>
              ) : null}
            </div>
          ) : (
            <div
              role="button"
              tabIndex={canEdit ? 0 : -1}
              onKeyDown={(e) => {
                if (!canEdit) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onClick={() => canEdit && fileInputRef.current?.click()}
              onDragOver={(e: DragEvent<HTMLDivElement>) => {
                if (!canEdit) return;
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e: DragEvent<HTMLDivElement>) => {
                if (!canEdit) return;
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void stageLocalFile(file);
              }}
              className={`border-border bg-surface rounded-lg border border-dashed px-4 py-8 text-center transition-colors ${
                canEdit
                  ? "hover:border-primary/40 cursor-pointer"
                  : "opacity-60"
              } ${dragging ? "border-primary bg-primary/5" : ""}`}
            >
              <div className="bg-primary/10 text-primary mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full">
                <Upload className="h-5 w-5" />
              </div>
              <p className="text-foreground text-sm font-medium">
                Arrastra el archivo .xls aquí o haz clic para elegir
              </p>
              <p className="text-muted-foreground mt-1 text-xs">
                {APPLICANTS_FORMAT_HINT}
              </p>
            </div>
          )}
        </Card>
      </div>

      <SpreadsheetPreviewDialog
        open={previewOpen}
        onOpenChange={(open) => {
          setPreviewOpen(open);
          if (!open) {
            setPreviewFile(null);
            setPreviewName(null);
          }
        }}
        file={previewFile}
        fileName={previewName ?? localFileName}
        loading={loadingPreview}
      />
    </>
  );
}
