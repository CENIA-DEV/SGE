// The pauta document structure is owned by lib/guideline-draft.ts; re-exported
// so callers take the whole guideline vocabulary from this module.
export type {
  GuidelineCriterion,
  GuidelineFactor,
  GuidelineSubfactor,
} from "@/lib/guideline-draft";

import type { GuidelineFactor } from "@/lib/guideline-draft";

import { PUBLIC_BASE, readDetail, sendJson } from "./client";
import type { EvaluationProcess } from "./evaluation-processes";

/**
 * A guideline as embedded in an evaluation process (`process.guideline`).
 * Carries no viewer permissions or process count: fetch the guideline itself
 * when those are needed.
 */
export type GuidelineSummary = {
  id: string;
  url: string;
  name: string;
  score: number;
  used_for_evaluation: boolean;
  created_by_id: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
};

export type Guideline = GuidelineSummary & {
  evaluation_process_count: number;
  /**
   * Resolved by the backend for the current viewer with the same rules the
   * routes enforce. Gate edit/delete affordances on these instead of
   * re-deriving permissions here, which offered buttons that then 403'd.
   */
  can_edit: boolean;
  can_delete: boolean;
};

export type GuidelineDetail = Guideline & {
  factors: GuidelineFactor[];
  has_system_version: boolean;
};

export type GuidelineContentPayload = {
  name: string;
  factors: GuidelineFactor[];
};

export type GuidelineCreatePayload = GuidelineContentPayload & {
  /** Generate this as the given process's own system draft, attached to it. */
  for_process_id?: string;
  /** Opaque id of the zero-score draft this came from (see generate-draft). */
  system_draft_id?: string;
};

export type GuidelineDuplicatePayload = {
  /** Fork this as the given process's own system draft, attached to it. */
  for_process_id?: string;
  name?: string;
};

export async function listGuidelines(): Promise<Guideline[]> {
  const res = await fetch(`${PUBLIC_BASE}/guidelines`, {
    credentials: "include",
  });
  return res.ok ? ((await res.json()) as Guideline[]) : [];
}

export async function getGuideline(
  guidelineId: string,
): Promise<GuidelineDetail | null> {
  const res = await fetch(`${PUBLIC_BASE}/guidelines/${guidelineId}`, {
    credentials: "include",
  });
  return res.ok ? ((await res.json()) as GuidelineDetail) : null;
}

export async function getGuidelineSystemVersion(
  guidelineId: string,
): Promise<GuidelineDetail | null> {
  const res = await fetch(
    `${PUBLIC_BASE}/guidelines/${guidelineId}/system-version`,
    { credentials: "include" },
  );
  return res.ok ? ((await res.json()) as GuidelineDetail) : null;
}

export const STAFF_CATEGORY_OPTIONS = [
  "Auxiliar",
  "Administrativo",
  "Técnico",
  "Profesional",
  "Encargado/Coordinador (jefatura intermedia)",
] as const;

export type StaffCategory = (typeof STAFF_CATEGORY_OPTIONS)[number];

/**
 * What POST /generate-draft returns. Distinct from `GuidelineDraft` in
 * lib/guideline-draft.ts, which is the editor's working copy: this one is
 * never saved yet, so it has no `id` and always carries the `draft_id`.
 */
export type GuidelineDraftResponse = {
  name: string;
  factors: GuidelineFactor[];
  draft_id: string;
};

export async function generateGuidelineDraft(payload: {
  staff_category: StaffCategory;
  job_description: string;
}): Promise<{ ok: boolean; draft?: GuidelineDraftResponse; error?: string }> {
  const res = await sendJson(
    `${PUBLIC_BASE}/guidelines/generate-draft`,
    "POST",
    payload,
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, draft: (await res.json()) as GuidelineDraftResponse };
}

/**
 * Delete the server-side draft object for a generated pauta the user never
 * saved. Best-effort: failures are the caller's to ignore, since the backend
 * treats an uncollected draft as garbage either way.
 */
export async function discardGuidelineDraft(draftId: string): Promise<void> {
  await fetch(`${PUBLIC_BASE}/guidelines/drafts/${draftId}`, {
    method: "DELETE",
    credentials: "include",
  }).catch(() => undefined);
}

export async function createGuideline(
  payload: GuidelineCreatePayload,
): Promise<{ ok: boolean; guideline?: GuidelineDetail; error?: string }> {
  const res = await sendJson(`${PUBLIC_BASE}/guidelines`, "POST", payload);
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, guideline: (await res.json()) as GuidelineDetail };
}

export async function updateGuideline(
  guidelineId: string,
  payload: GuidelineContentPayload,
): Promise<{ ok: boolean; guideline?: GuidelineDetail; error?: string }> {
  const res = await sendJson(
    `${PUBLIC_BASE}/guidelines/${guidelineId}`,
    "PUT",
    payload,
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, guideline: (await res.json()) as GuidelineDetail };
}

export async function duplicateGuideline(
  guidelineId: string,
  payload: GuidelineDuplicatePayload = {},
): Promise<{ ok: boolean; guideline?: GuidelineDetail; error?: string }> {
  const res = await sendJson(
    `${PUBLIC_BASE}/guidelines/${guidelineId}/duplicate`,
    "POST",
    payload,
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, guideline: (await res.json()) as GuidelineDetail };
}

export async function deleteGuideline(
  guidelineId: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(`${PUBLIC_BASE}/guidelines/${guidelineId}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true };
}

export async function listGuidelineProcesses(
  guidelineId: string,
): Promise<EvaluationProcess[]> {
  const res = await fetch(
    `${PUBLIC_BASE}/guidelines/${guidelineId}/processes`,
    { credentials: "include" },
  );
  return res.ok ? ((await res.json()) as EvaluationProcess[]) : [];
}
