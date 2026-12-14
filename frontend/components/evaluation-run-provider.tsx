"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { evaluateProcess, generateGuidelineDraft } from "@/lib/api";
import { clearStagedApplicationFile } from "@/lib/applications-staging";
import {
  clampGeneratedFactors,
  processLinkToSearchParams,
} from "@/lib/guideline-draft";
import type {
  EvaluationRun,
  EvaluationRunContextValue,
  EvaluationStartedNotice,
  FinishListener,
  StartGuidelineInput,
  StartInput,
} from "@/components/evaluation-run-types";
import {
  getPendingGuidelineServerSnapshot,
  getPendingGuidelineSnapshot,
  setPendingGuideline,
  subscribeToPendingGuideline,
} from "@/components/pending-guideline-store";
import {
  EvaluationRunDialog,
  EvaluationStartedDialog,
} from "@/components/evaluation-run-dialogs";

export type {
  EvaluationRun,
  EvaluationStartedNotice,
  LoadingRunKind,
  PendingGuidelineDraft,
} from "@/components/evaluation-run-types";

const GUIDELINE_MESSAGES = [
  "Generando pauta…",
  "Alineando requisitos…",
  "Definiendo criterios de evaluación…",
  "Ponderando factores…",
  "Ordenando la rúbrica…",
  "Preparando la pauta…",
] as const;

const MESSAGE_INTERVAL_MS = 3300;
const MIN_LOADING_MS = 20_000;
const PROGRESS_INTERVAL_MS = 450;
const PROGRESS_STEP = 2;
/** The bar waits here until the server answers; 100 is only on success. */
const PROGRESS_CEILING = 92;

const EvaluationRunContext = createContext<EvaluationRunContextValue | null>(
  null,
);

export function useEvaluationRun() {
  const ctx = useContext(EvaluationRunContext);
  if (!ctx) {
    throw new Error("useEvaluationRun necesita <EvaluationRunProvider>.");
  }
  return ctx;
}

/**
 * Keeps one evaluation alive above the pages, so leaving the process detail
 * does not interrupt it: the dialog and the minimized pill are rendered here
 * and survive every navigation inside the layout.
 */
export function EvaluationRunProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [run, setRun] = useState<EvaluationRun | null>(null);
  const [startedNotice, setStartedNotice] =
    useState<EvaluationStartedNotice | null>(null);
  const { pending: pendingGuideline, ready: pendingGuidelineReady } =
    useSyncExternalStore(
      subscribeToPendingGuideline,
      getPendingGuidelineSnapshot,
      getPendingGuidelineServerSnapshot,
    );
  const [messageIndex, setMessageIndex] = useState(0);
  const runningRef = useRef(false);
  const listenersRef = useRef(new Set<FinishListener>());
  const running = run !== null;

  useEffect(() => {
    if (!running) return;
    const count = GUIDELINE_MESSAGES.length;
    const id = window.setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % count);
    }, MESSAGE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [running, run?.kind]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRun((prev) =>
        prev
          ? {
              ...prev,
              progress: Math.min(
                PROGRESS_CEILING,
                prev.progress + PROGRESS_STEP,
              ),
            }
          : prev,
      );
    }, PROGRESS_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [running]);

  const setMinimized = useCallback((minimized: boolean) => {
    setRun((prev) => (prev ? { ...prev, minimized } : prev));
  }, []);

  const onFinished = useCallback((listener: FinishListener) => {
    const listeners = listenersRef.current;
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const start = useCallback(
    async ({ process, file, applicantCount }: StartInput) => {
      if (runningRef.current) {
        toast.error("Ya hay una tarea en curso.");
        return;
      }
      runningRef.current = true;
      setMessageIndex(0);
      setRun({
        kind: "evaluation",
        processId: process.id,
        code: process.code,
        name: process.name,
        fileName: file?.name ?? "",
        progress: 4,
        minimized: false,
      });

      try {
        const result = await evaluateProcess(process, file, applicantCount);
        if (!result.ok || !result.process) {
          toast.error(result.error ?? "No se pudo iniciar la evaluación.");
          return;
        }

        // The request only queued the pipeline run; there is nothing left to
        // wait for here, so no artificial minimum and no progress to 100.
        await clearStagedApplicationFile(process.id).catch(() => undefined);
        for (const listener of Array.from(listenersRef.current)) {
          listener(result.process);
        }
        setStartedNotice({
          processId: process.id,
          code: process.code,
          name: result.process.name,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Error de red al evaluar.";
        toast.error("No se pudo iniciar la evaluación", {
          description: message,
        });
      } finally {
        runningRef.current = false;
        setRun(null);
      }
    },
    [],
  );

  const dismissStartedNotice = useCallback(() => setStartedNotice(null), []);

  const startGuideline = useCallback(
    async (input: StartGuidelineInput) => {
      if (runningRef.current) {
        toast.error("Ya hay una tarea en curso.");
        return;
      }
      runningRef.current = true;
      setMessageIndex(0);
      setRun({
        kind: "guideline",
        processId: "",
        code: "",
        name: input.name?.trim() || "Generando pauta…",
        fileName: "",
        progress: 4,
        minimized: false,
      });

      const startedAt = Date.now();
      try {
        const generated = await generateGuidelineDraft({
          staff_category: input.staffCategory,
          job_description: input.jobDescription,
        });
        if (!generated.ok || !generated.draft) {
          toast.error("No se pudo generar la pauta", {
            description: generated.error,
          });
          return;
        }
        const name = input.name?.trim() || generated.draft.name;
        setRun((prev) => (prev ? { ...prev, name } : prev));

        const remaining = MIN_LOADING_MS - (Date.now() - startedAt);
        if (remaining > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, remaining));
        }
        setRun((prev) => (prev ? { ...prev, progress: 100 } : prev));

        toast.success("Pauta generada", {
          description: "Revisa los criterios y ajústalos si lo necesitas.",
        });

        setPendingGuideline({
          draft: {
            name,
            factors: clampGeneratedFactors(generated.draft.factors),
            draft_id: generated.draft.draft_id,
          },
          linkToProcess: input.linkToProcess,
        });

        const basePath = input?.basePath ?? "/pautas";
        const editorHref = input?.linkToProcess
          ? `${basePath}/nueva?${processLinkToSearchParams(input.linkToProcess)}`
          : `${basePath}/nueva`;
        router.push(editorHref);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Error de red al generar la pauta.";
        toast.error("No se pudo generar la pauta", { description: message });
      } finally {
        runningRef.current = false;
        setRun(null);
      }
    },
    [router],
  );

  const value = useMemo<EvaluationRunContextValue>(
    () => ({
      run,
      start,
      startGuideline,
      setMinimized,
      onFinished,
      startedNotice,
      dismissStartedNotice,
      pendingGuideline,
      setPendingGuideline,
      pendingGuidelineReady,
    }),
    [
      run,
      start,
      startGuideline,
      setMinimized,
      onFinished,
      startedNotice,
      dismissStartedNotice,
      pendingGuideline,
      pendingGuidelineReady,
    ],
  );

  const isGuideline = run?.kind === "guideline";
  const messages = GUIDELINE_MESSAGES;
  const message = messages[messageIndex % messages.length];

  return (
    <EvaluationRunContext.Provider value={value}>
      {children}

      {run ? (
        <EvaluationRunDialog
          run={run}
          isGuideline={isGuideline}
          message={message}
          setMinimized={setMinimized}
        />
      ) : null}

      {startedNotice ? (
        <EvaluationStartedDialog
          startedNotice={startedNotice}
          dismissStartedNotice={dismissStartedNotice}
        />
      ) : null}
    </EvaluationRunContext.Provider>
  );
}
