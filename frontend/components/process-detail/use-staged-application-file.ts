import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { parseSpreadsheetPreview } from "@/lib/parse-spreadsheet-preview";
import { countApplicants } from "@/lib/spreadsheet-preview-core";
import {
  checkApplicantsColumns,
  columnsCheckFailed,
  type ApplicantsColumnsCheck,
  type ColumnsCheckState,
} from "@/lib/applicants-columns";
import {
  clearStagedApplicationFile,
  getStagedApplicationFile,
  saveStagedApplicationFile,
} from "@/lib/applications-staging";
import {
  validateApplicationsFile,
  type ApplicantsFileValidation,
} from "@/lib/api";
import { applicantsFileError } from "./constants";

/**
 * The applications spreadsheet staged in this browser for a process: loaded
 * once from the browser store, counted in the preview worker, and replaced or
 * discarded before evaluating.
 */
export function useStagedApplicationFile({
  processId,
  canEdit,
  onStagingChange,
}: {
  processId: string;
  canEdit: boolean;
  onStagingChange?: (
    file: File | null,
    applicantCount: number | null,
    columns?: ColumnsCheckState,
  ) => void;
}) {
  const memoryFileRef = useRef<File | null>(null);
  const [loadingStaging, setLoadingStaging] = useState(true);
  const [savingStaging, setSavingStaging] = useState(false);
  const [localFileName, setLocalFileName] = useState<string | null>(null);
  const [localCount, setLocalCount] = useState<number | null>(null);
  const [countingLocal, setCountingLocal] = useState(false);
  /** The staged file's columns against the pipeline's; null until checked. */
  const [columnsCheck, setColumnsCheck] =
    useState<ApplicantsColumnsCheck | null>(null);
  /** The backend running the file through the pipeline's own parser. */
  const [validatingEngine, setValidatingEngine] = useState(false);
  const [engineValidation, setEngineValidation] =
    useState<ApplicantsFileValidation | null>(null);
  /** Why the backend check could not run; evaluate repeats it anyway. */
  const [engineError, setEngineError] = useState<string | null>(null);

  /**
   * Count the applicants of the staged file so the number is visible before
   * evaluating, report it with the file, and check it in two steps: its
   * column names against the ones the pipeline reads (in the preview worker,
   * instant feedback), then, if those pass, the whole file through the
   * pipeline's own parser in the backend, which also catches bad values.
   */
  const countLocalFile = useCallback(
    async (file: File) => {
      setCountingLocal(true);
      setColumnsCheck(null);
      setEngineValidation(null);
      setEngineError(null);
      setValidatingEngine(false);
      let count: number | null = null;
      let check: ApplicantsColumnsCheck | null = null;
      try {
        const preview = await parseSpreadsheetPreview(file, file.name);
        count = countApplicants(preview);
        check = checkApplicantsColumns(preview);
      } catch {
        // Not worth a toast: the file may still be evaluated, and the backend
        // counts it again on upload.
      }
      // Replaced or removed while it was being counted: reporting it now would
      // stage this file again behind the card showing the current one.
      if (memoryFileRef.current !== file) {
        if (memoryFileRef.current === null) setCountingLocal(false);
        return;
      }
      setLocalCount(count);
      setColumnsCheck(check);
      setCountingLocal(false);
      // Columns already wrong: the backend would only repeat the same failure.
      if (check && columnsCheckFailed(check)) {
        onStagingChange?.(file, count, "failed");
        return;
      }

      onStagingChange?.(file, count, "checking");
      setValidatingEngine(true);
      let state: ColumnsCheckState = "unchecked";
      try {
        const result = await validateApplicationsFile(file);
        if (memoryFileRef.current !== file) return;
        if (result.ok && result.validation) {
          setEngineValidation(result.validation);
          state = result.validation.valid ? "ok" : "failed";
        } else {
          setEngineError(
            result.error ?? "No se pudo validar el archivo con el motor.",
          );
        }
      } catch {
        if (memoryFileRef.current !== file) return;
        setEngineError("No se pudo validar el archivo con el motor.");
      } finally {
        if (memoryFileRef.current === file) setValidatingEngine(false);
      }
      onStagingChange?.(file, count, state);
    },
    [onStagingChange],
  );

  useEffect(() => {
    let cancelled = false;
    getStagedApplicationFile(processId)
      .then(async (staged) => {
        if (cancelled) return;
        if (!staged) {
          memoryFileRef.current = null;
          setLocalFileName(null);
          onStagingChange?.(null, null);
          return;
        }
        const rebuilt = new File([staged.buffer.slice(0)], staged.name, {
          type: staged.type || "application/octet-stream",
        });
        // Staged before only the portal's .xls was accepted: evaluating it
        // would just fail, so drop it now and say why.
        const error = await applicantsFileError(rebuilt);
        if (cancelled) return;
        if (error) {
          void clearStagedApplicationFile(processId).catch(() => undefined);
          memoryFileRef.current = null;
          setLocalFileName(null);
          onStagingChange?.(null, null);
          toast.error("Se quitó el Excel cargado", {
            description: `${staged.name}: ${error.description}`,
          });
          return;
        }
        memoryFileRef.current = rebuilt;
        setLocalFileName(staged.name);
        onStagingChange?.(rebuilt, null, "checking");
        void countLocalFile(rebuilt);
      })
      .catch(() => {
        if (cancelled) return;
        memoryFileRef.current = null;
        setLocalFileName(null);
        onStagingChange?.(null, null);
      })
      .finally(() => {
        if (!cancelled) setLoadingStaging(false);
      });
    return () => {
      cancelled = true;
    };
  }, [processId, onStagingChange, countLocalFile]);

  const stageLocalFile = async (file: File) => {
    if (!canEdit) return;
    const error = await applicantsFileError(file);
    if (error) {
      toast.error(error.title, { description: error.description });
      return;
    }
    setSavingStaging(true);
    try {
      memoryFileRef.current = file;
      setLocalFileName(file.name);
      onStagingChange?.(file, null, "checking");
      void countLocalFile(file);
      await saveStagedApplicationFile(processId, file);
      toast.success("Archivo asociado al formulario", {
        description: "Pulsa Evaluar para registrar esta evaluación.",
      });
    } catch {
      toast.error("No se pudo guardar el archivo en este navegador.");
      memoryFileRef.current = null;
      setLocalFileName(null);
      onStagingChange?.(null, null);
    } finally {
      setSavingStaging(false);
    }
  };

  const removeLocalFile = async () => {
    if (!canEdit) return;
    try {
      await clearStagedApplicationFile(processId);
      memoryFileRef.current = null;
      setLocalFileName(null);
      setLocalCount(null);
      setColumnsCheck(null);
      setEngineValidation(null);
      setEngineError(null);
      setValidatingEngine(false);
      onStagingChange?.(null, null);
      toast.success("Archivo quitado del formulario");
    } catch {
      toast.error("No se pudo quitar el archivo.");
    }
  };

  return {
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
  };
}
