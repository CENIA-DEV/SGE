/** Guideline (pauta) structure: factor -> subfactor -> criterio. */

import {
  GUIDELINE_NAME_MAX_LENGTH,
  PROCESS_NAME_MAX_LENGTH,
  PROCESS_REQUIRED_PROFILE_MAX_LENGTH,
} from "@/lib/limits";

/**
 * Guards the one score rule the backend still enforces on write:
 * `puntaje_minimo_aprobacion <= puntaje_maximo`, in
 * `_GuidelineWriteContent._check_minimum_within_maximum`
 * (backend/app/schemas/guideline.py). A looser value here lets the Save button
 * enable for a factor the API will reject with a 422.
 */
export const SCORE_TOLERANCE = 0.01;

/**
 * Must match _JOB_DESCRIPTION_MIN_LENGTH in
 * backend/app/schemas/guideline_generation.py, which rejects a shorter
 * description with a 422. Checked before starting the generation so the user
 * is told to complete the job profile up front, instead of after the spinner.
 */
export const JOB_DESCRIPTION_MIN_LENGTH = 10;

/**
 * Must match _JOB_DESCRIPTION_MAX_LENGTH in the same backend schema. It covers
 * `processJobDescription` with both the name and the profile at their caps, so
 * a saved process can always be drafted; the check stays here for free-form
 * descriptions and as a guard if the caps drift apart.
 */
export const JOB_DESCRIPTION_MAX_LENGTH =
  PROCESS_NAME_MAX_LENGTH + 2 + PROCESS_REQUIRED_PROFILE_MAX_LENGTH;

/**
 * Default name of a pauta created for a process ("Hacer copia", generation).
 * The process name may be longer than a pauta name allows, so it is cut with
 * an ellipsis instead of failing the save with a 422.
 */
export function processGuidelineName(processName?: string | null): string {
  const name = processName?.trim();
  if (!name) return "Nueva pauta";
  const full = `Pauta · ${name}`;
  return full.length <= GUIDELINE_NAME_MAX_LENGTH
    ? full
    : `${full.slice(0, GUIDELINE_NAME_MAX_LENGTH - 1).trimEnd()}…`;
}

/**
 * The prompt sent to /generate-draft for a process: its name plus the job
 * profile, which is the only description the process records. Returns the
 * trimmed text, so callers can length-check exactly what the API will see.
 */
export function processJobDescription(process: {
  name?: string | null;
  required_profile?: string | null;
}): string {
  return [process.name, process.required_profile]
    .filter(Boolean)
    .join("\n\n")
    .trim();
}

/**
 * One graded tier ("tramo") of a subfactor. An applicant falls into a single
 * tier, so the tiers of a subfactor are alternatives, not components that add
 * up — hence `subfactorMaxScore` takes the largest, not the sum.
 */
export type GuidelineCriterion = {
  id: string;
  criterio: string;
  puntaje: number;
};

export type GuidelineSubfactor = {
  id: string;
  subfactor: string;
  criteria: GuidelineCriterion[];
};

/**
 * `puntaje_maximo` is deliberately absent: the backend derives it from the
 * tiers and only echoes it back, so the source of truth here is
 * `factorMaxScore`.
 */
export type GuidelineFactor = {
  id: string;
  factor: string;
  puntaje_minimo_aprobacion: number;
  subfactors: GuidelineSubfactor[];
};

export type GuidelineDraft = {
  id?: string;
  name: string;
  factors: GuidelineFactor[];
  /** Opaque id of the zero-score draft this came from (see generate-draft). */
  draft_id?: string;
};

/**
 * A generated pauta covers exactly two evaluation phases — estudios y
 * capacitación, and experiencia laboral — mirroring the two stages the
 * generator prompt fixes (`education_and_training_stage` /
 * `work_experience_stage` in backend/app/schemas/guideline_generation.py).
 */
const MAX_GENERATED_FACTORS = 2;

/**
 * Keep only the first `MAX_GENERATED_FACTORS` factors of a generated draft.
 * The model is instructed to return the two phases and nothing else, but the
 * instruction is not a guarantee: anything beyond them is dropped here rather
 * than shown in the editor, where the user would have to delete it by hand.
 */
export function clampGeneratedFactors(
  factors: GuidelineFactor[],
): GuidelineFactor[] {
  return factors.slice(0, MAX_GENERATED_FACTORS);
}

/**
 * How the pauta editor links back to the process that sent the user there.
 * Carried across navigations in the query string, so it round-trips through
 * `parseProcessLink` / `processLinkToSearchParams` rather than being rebuilt
 * by hand at each call site.
 */
export type GuidelineProcessLink = {
  processId: string;
  access: "owner" | "admin";
  returnHref: string;
};

/** Structural, so both URLSearchParams and next's ReadonlyURLSearchParams fit. */
type ReadableParams = { get(name: string): string | null };

export function parseProcessLink(
  params: ReadableParams,
): GuidelineProcessLink | undefined {
  const processId = params.get("forProcess");
  const returnHref = params.get("returnTo");
  const access = params.get("access");
  if (!processId || !returnHref) return undefined;
  if (access !== "owner" && access !== "admin") return undefined;
  return { processId, access, returnHref };
}

export function processLinkToSearchParams(
  link: GuidelineProcessLink,
): URLSearchParams {
  return new URLSearchParams({
    forProcess: link.processId,
    access: link.access,
    returnTo: link.returnHref,
  });
}

function newId() {
  return crypto.randomUUID();
}

export function emptyCriterion(): GuidelineCriterion {
  return {
    id: newId(),
    criterio: "Nuevo criterio",
    puntaje: 0,
  };
}

export function emptySubfactor(): GuidelineSubfactor {
  return {
    id: newId(),
    subfactor: "Nuevo subfactor",
    criteria: [emptyCriterion()],
  };
}

/**
 * A subfactor's maximum: its best tier, not the sum of them. Mirrors
 * `GuidelineSubfactorSchema.puntaje_maximo` in the backend.
 */
export function subfactorMaxScore(subfactor: GuidelineSubfactor) {
  // reduce from 0 rather than Math.max(...list): a subfactor with no criteria
  // is reachable from the editor and Math.max() of nothing is -Infinity.
  return subfactor.criteria.reduce(
    (max, criterion) => Math.max(max, Number(criterion.puntaje) || 0),
    0,
  );
}

/** A factor's maximum: the sum of its subfactors' best tiers. */
export function factorMaxScore(factor: GuidelineFactor) {
  return factor.subfactors.reduce(
    (sum, subfactor) => sum + subfactorMaxScore(subfactor),
    0,
  );
}

/**
 * What a perfect applicant scores. Structural parameter so it takes both a
 * `GuidelineDraft` being edited and a `GuidelineDetail` from the API — the
 * latter matters because `Guideline.score` in SQL can lag a document written
 * before the maxima became derived.
 */
export function totalMaxScore(content: { factors: GuidelineFactor[] }) {
  return content.factors.reduce(
    (sum, factor) => sum + factorMaxScore(factor),
    0,
  );
}

export function guidelineCode(id: string) {
  return `PTA-${id.replace(/-/g, "").slice(-6).toUpperCase()}`;
}

// One decimal, es-CL like the rest of the app (see formatDateTime): scores are
// floats, and rounding what the user just typed would read as a bug.
const SCORE_FORMAT = new Intl.NumberFormat("es-CL", {
  maximumFractionDigits: 1,
});

/** Scores are shown in points everywhere; there is no percentage view. */
export function formatPoints(value: number) {
  return `${SCORE_FORMAT.format(Number(value) || 0)} pts`;
}
