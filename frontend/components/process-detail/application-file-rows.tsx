"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import {
  columnsCheckFailed,
  type ApplicantsColumnsCheck,
} from "@/lib/applicants-columns";
import type { ApplicantsFileValidation } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** One-line outcome of the file checks, under the applicant count. */
function ColumnsCheckStatus({
  checking,
  check,
  validating,
  engine,
  engineError,
}: {
  checking: boolean;
  check: ApplicantsColumnsCheck | null;
  validating: boolean;
  engine: ApplicantsFileValidation | null;
  engineError: string | null;
}) {
  if (checking || validating) {
    return (
      <span className="text-muted-foreground inline-flex items-center gap-1">
        <Loader2 className="h-3 w-3 animate-spin" />
        {checking
          ? "Verificando nombres de columnas…"
          : "Validando con el motor de evaluación…"}
      </span>
    );
  }
  if (engine && !engine.valid) {
    return (
      <span className="text-destructive inline-flex items-center gap-1">
        <XCircle className="h-3 w-3" />
        El motor no puede procesar este Excel
      </span>
    );
  }
  if (engineError && (!check || !columnsCheckFailed(check))) {
    return (
      <span className="text-muted-foreground inline-flex items-center gap-1">
        <AlertTriangle className="text-caution h-3 w-3" />
        No se pudo validar con el motor; se validará al evaluar
      </span>
    );
  }
  // The file could not be parsed here; the backend still checks its format.
  if (!check) return null;
  if (columnsCheckFailed(check)) {
    const essential = check.missingSections.filter((s) => s.essential);
    return (
      <span className="text-destructive inline-flex items-center gap-1">
        <XCircle className="h-3 w-3" />
        {essential.length > 0 && check.issues.length === 0
          ? `Falta la sección ${essential.map((s) => s.expected).join(", ")}`
          : "Las columnas no coinciden con el formato esperado"}
      </span>
    );
  }
  return (
    <span className="text-success-foreground inline-flex items-center gap-1">
      <CheckCircle2 className="h-3 w-3" />
      Formato válido
    </span>
  );
}

/** The spreadsheet staged in this browser, pending evaluation. */
export function StagedFileRow({
  localFileName,
  countingLocal,
  localCount,
  columnsCheck,
  validatingEngine,
  engineValidation,
  engineError,
  canEdit,
  onPreview: openLocalPreview,
  onReplace,
  onRemove: removeLocalFile,
}: {
  localFileName: string;
  countingLocal: boolean;
  localCount: number | null;
  columnsCheck: ApplicantsColumnsCheck | null;
  validatingEngine: boolean;
  engineValidation: ApplicantsFileValidation | null;
  engineError: string | null;
  canEdit: boolean;
  onPreview: () => void;
  onReplace: () => void;
  onRemove: () => Promise<void>;
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-200">
        <FileSpreadsheet className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-foreground truncate text-sm font-medium">
              {localFileName}
            </p>
            <p className="mt-0.5 text-xs font-medium text-amber-800/80 dark:text-amber-200/80">
              {countingLocal ? (
                <span className="inline-flex items-center gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Contando postulantes…
                </span>
              ) : localCount !== null ? (
                <>{localCount} postulantes</>
              ) : (
                <>Asociado en el formulario</>
              )}
            </p>
            <p className="mt-0.5 text-xs font-medium">
              <ColumnsCheckStatus
                checking={countingLocal}
                check={columnsCheck}
                validating={validatingEngine}
                engine={engineValidation}
                engineError={engineError}
              />
            </p>
          </div>
          <TooltipProvider delay={300}>
            <div className="flex shrink-0 items-center gap-1">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={openLocalPreview}
                      aria-label="Previsualizar Excel"
                    />
                  }
                >
                  <Eye className="h-4 w-4" />
                </TooltipTrigger>
                <TooltipContent>Previsualizar</TooltipContent>
              </Tooltip>
              {canEdit ? (
                <>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={onReplace}
                          aria-label="Reemplazar archivo"
                        />
                      }
                    >
                      <Upload className="h-4 w-4" />
                    </TooltipTrigger>
                    <TooltipContent>Reemplazar archivo</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => void removeLocalFile()}
                          aria-label="Descartar archivo"
                        />
                      }
                    >
                      <X className="h-4 w-4" />
                    </TooltipTrigger>
                    <TooltipContent>Descartar archivo</TooltipContent>
                  </Tooltip>
                </>
              ) : null}
            </div>
          </TooltipProvider>
        </div>
      </div>
    </div>
  );
}

/** The spreadsheet already stored with the process. */
export function AssociatedFileRow({
  process,
  associatedFileName,
  downloading,
  loadingPreview,
  onDownload: downloadAssociated,
  onPreview: openAssociatedPreview,
}: {
  process: { applicant_count: number };
  associatedFileName: string | null;
  downloading: boolean;
  loadingPreview: boolean;
  onDownload: () => Promise<void>;
  onPreview: () => Promise<void>;
}) {
  return (
    <div className="border-border bg-surface flex items-start gap-3 rounded-lg border p-3">
      <div className="bg-primary/10 text-primary mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md">
        {downloading || loadingPreview ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <CheckCircle2 className="h-4 w-4" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-foreground text-sm font-medium">
              Postulaciones asociadas
            </p>
            <TooltipProvider delay={300}>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      onClick={() => void downloadAssociated()}
                      disabled={downloading}
                      className="text-primary hover:text-primary/80 mt-0.5 truncate text-left text-sm font-medium underline-offset-2 hover:underline disabled:opacity-60"
                    />
                  }
                >
                  {associatedFileName}
                </TooltipTrigger>
                <TooltipContent>Descargar archivo</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <p className="text-muted-foreground mt-0.5 text-xs">
              {process.applicant_count} postulantes · detalle en Resultados
            </p>
          </div>
          <TooltipProvider delay={300}>
            <div className="flex shrink-0 items-center gap-1">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => void openAssociatedPreview()}
                      disabled={loadingPreview}
                      aria-label="Previsualizar Excel"
                    />
                  }
                >
                  {loadingPreview ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </TooltipTrigger>
                <TooltipContent>Previsualizar</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => void downloadAssociated()}
                      disabled={downloading}
                      aria-label="Descargar Excel"
                    />
                  }
                >
                  {downloading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                </TooltipTrigger>
                <TooltipContent>Descargar archivo</TooltipContent>
              </Tooltip>
            </div>
          </TooltipProvider>
        </div>
      </div>
    </div>
  );
}
