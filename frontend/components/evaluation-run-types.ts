import type { EvaluationProcess, StaffCategory } from "@/lib/api";
import type {
  GuidelineDraft,
  GuidelineProcessLink,
} from "@/lib/guideline-draft";

export type LoadingRunKind = "evaluation" | "guideline";

/**
 * Shown once the pipeline run is queued. The scoring itself happens in Google
 * Cloud Workflows over several minutes, so the UI deliberately stops here
 * instead of polling: the owner is emailed when the run ends, and the process
 * page offers a manual refresh for whoever stays on it.
 */
export type EvaluationStartedNotice = {
  processId: string;
  code: string;
  name: string;
};

export type EvaluationRun = {
  kind: LoadingRunKind;
  processId: string;
  code: string;
  name: string;
  fileName: string;
  progress: number;
  minimized: boolean;
};

export type StartInput = {
  process: EvaluationProcess;
  /** Omitted to re-run a process whose spreadsheet is already stored. */
  file?: File | null;
  /** Applicants counted in the browser from `file`, stored as-is. */
  applicantCount?: number | null;
};

export type StartGuidelineInput = {
  name?: string;
  staffCategory: StaffCategory;
  jobDescription: string;
  /** Where to open the editor, e.g. /pautas or /admin/pautas */
  basePath?: string;
  /** When set, saving the guideline in the editor associates it back to this process. */
  linkToProcess?: GuidelineProcessLink;
};

export type PendingGuidelineDraft = {
  draft: GuidelineDraft;
  /**
   * Fallback for the process link when the URL has lost it — read by
   * `GuidelineNewPage`, which still prefers the query string.
   */
  linkToProcess?: GuidelineProcessLink;
};

export type FinishListener = (updated: EvaluationProcess) => void;

export type EvaluationRunContextValue = {
  run: EvaluationRun | null;
  start: (input: StartInput) => Promise<void>;
  startGuideline: (input: StartGuidelineInput) => Promise<void>;
  setMinimized: (minimized: boolean) => void;
  /** Notified when a run succeeds, whoever started it. Returns an unsubscribe. */
  onFinished: (listener: FinishListener) => () => void;
  /** The "we'll email you" confirmation, while it is on screen. */
  startedNotice: EvaluationStartedNotice | null;
  dismissStartedNotice: () => void;
  pendingGuideline: PendingGuidelineDraft | null;
  setPendingGuideline: (pending: PendingGuidelineDraft | null) => void;
  /**
   * False until the persisted draft has been read back, which only happens
   * after mount (sessionStorage does not exist during SSR). Consumers must
   * wait for it before concluding there is no draft, or a reload flashes
   * "no draft" before rehydrating.
   */
  pendingGuidelineReady: boolean;
};
