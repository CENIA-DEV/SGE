import type { PendingGuidelineDraft } from "@/components/evaluation-run-types";

/**
 * Where the not-yet-saved draft is parked so a reload of /pautas/nueva does not
 * lose it: the document is already in GCS under its `draft_id`, but the editor
 * only ever received it through React state. Per tab (sessionStorage) because
 * two tabs generating at once are two independent drafts, and cleared as soon
 * as the draft is saved or discarded.
 */
const PENDING_GUIDELINE_KEY = "sge.pendingGuideline";

function readPendingGuideline(): PendingGuidelineDraft | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_GUIDELINE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingGuidelineDraft;
    // Shape-check what the editor indexes into, so a stale or hand-edited
    // entry cannot crash the page it rehydrates.
    if (typeof parsed?.draft?.name !== "string") return null;
    if (!Array.isArray(parsed.draft.factors)) return null;
    return parsed;
  } catch {
    // Unavailable (private mode, blocked storage) or unparseable: the draft is
    // simply not recoverable, which is the pre-existing behaviour.
    return null;
  }
}

function writePendingGuideline(pending: PendingGuidelineDraft | null) {
  try {
    if (pending === null) {
      window.sessionStorage.removeItem(PENDING_GUIDELINE_KEY);
      return;
    }
    window.sessionStorage.setItem(
      PENDING_GUIDELINE_KEY,
      JSON.stringify(pending),
    );
  } catch {
    // Persistence is a convenience; the in-memory state still works.
  }
}

type PendingGuidelineSnapshot = {
  pending: PendingGuidelineDraft | null;
  /** False only before the first client read; see `pendingGuidelineReady`. */
  ready: boolean;
};

/**
 * The parked draft as an external store read through useSyncExternalStore,
 * rather than React state seeded in an effect: sessionStorage does not exist
 * during SSR, so `getServerSnapshot` renders the not-ready state and the first
 * client read swaps it in — no hydration mismatch, and no setState in an
 * effect body. The snapshot object is cached so repeated reads are referentially
 * equal, which is what the hook compares.
 */
const PENDING_GUIDELINE_SERVER_SNAPSHOT: PendingGuidelineSnapshot = {
  pending: null,
  ready: false,
};

let pendingGuidelineSnapshot = PENDING_GUIDELINE_SERVER_SNAPSHOT;
const pendingGuidelineListeners = new Set<() => void>();

export function subscribeToPendingGuideline(onChange: () => void) {
  pendingGuidelineListeners.add(onChange);
  return () => {
    pendingGuidelineListeners.delete(onChange);
  };
}

export function getPendingGuidelineSnapshot(): PendingGuidelineSnapshot {
  // Only ever called on the client, so the storage read is safe here.
  if (!pendingGuidelineSnapshot.ready) {
    pendingGuidelineSnapshot = { pending: readPendingGuideline(), ready: true };
  }
  return pendingGuidelineSnapshot;
}

export function getPendingGuidelineServerSnapshot(): PendingGuidelineSnapshot {
  return PENDING_GUIDELINE_SERVER_SNAPSHOT;
}

/** Module-level, so it is referentially stable for the context value. */
export function setPendingGuideline(pending: PendingGuidelineDraft | null) {
  pendingGuidelineSnapshot = { pending, ready: true };
  writePendingGuideline(pending);
  for (const listener of Array.from(pendingGuidelineListeners)) {
    listener();
  }
}
