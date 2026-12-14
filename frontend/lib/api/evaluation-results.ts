import { processApiBase, readDetail } from "./client";
import type { EvaluationProcess } from "./evaluation-processes";
import {
  applicantCache,
  explanationCache,
  guidelineScoresCache,
  resultsCache,
} from "./run-cache";

/** One scorer's verdict on a candidate, as written by the pipeline. */
export type EvaluationSystemScore = {
  rank: number;
  score: number;
};

/**
 * A candidate's place in the fused ranking.
 *
 * `fusion_score` is a reciprocal-rank-fusion value, not a 0-1 similarity — it
 * only means something relative to the other entries of the same run, so never
 * render it as a percentage.
 */
export type EvaluationResultEntry = {
  rank: number;
  cv_id: number;
  full_name: string;
  fusion_score: number;
  lexical: EvaluationSystemScore;
  semantic: EvaluationSystemScore;
  coverage: EvaluationSystemScore;
};

export type EvaluationResults = {
  process_id: string;
  applicant_count: number;
  entries: EvaluationResultEntry[];
};

/** Already-loaded results of a process, if any, without a request. */
export function peekProcessResults(
  processId: string,
): EvaluationResults | undefined {
  return resultsCache.get(processId);
}

/** Already-loaded pauta scores of a process, if any, without a request. */
export function peekGuidelineScores(
  processId: string,
): GuidelineScores | undefined {
  return guidelineScoresCache.get(processId);
}

/** The ranking of a finished run, through whichever scope the viewer holds. */
export async function getProcessResults(
  process: EvaluationProcess,
): Promise<{ ok: boolean; results?: EvaluationResults; error?: string }> {
  const cached = resultsCache.get(process.id);
  if (cached) return { ok: true, results: cached };
  const res = await fetch(`${processApiBase(process)}/results`, {
    credentials: "include",
  });
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  const results = (await res.json()) as EvaluationResults;
  resultsCache.set(process.id, results);
  return { ok: true, results };
}

export type GuidelineCriterionEvaluation = {
  criterion_description: string;
  assigned_points: number;
  max_points: number;
  is_met: boolean;
  verbatim_evidence: string | null;
};

export type GuidelineSubfactorEvaluation = {
  subfactor_name: string;
  criteria_evaluations: GuidelineCriterionEvaluation[];
  subfactor_score: number;
  subfactor_max_score: number;
};

export type GuidelineFactorEvaluation = {
  factor_name: string;
  subfactors: GuidelineSubfactorEvaluation[];
  factor_score: number;
  factor_max_score: number;
};

export type GuidelineScoreDetails = {
  candidate_name: string | null;
  evaluation_summary: string | null;
  factors_evaluation: GuidelineFactorEvaluation[];
  total_score: number;
  max_total_score: number;
  compliance_percentage: number;
};

/**
 * One applicant's pauta score. An applicant the pipeline could not evaluate
 * has `score` and `evaluation` null and the reason in `error`.
 */
export type GuidelineScoreEntry = {
  cv_id: number;
  score: number | null;
  evaluation: GuidelineScoreDetails | null;
  error: string | null;
};

/** An evaluated applicant: one that has a score and its breakdown. */
export type EvaluatedGuidelineScoreEntry = GuidelineScoreEntry & {
  score: number;
  evaluation: GuidelineScoreDetails;
};

export function isEvaluated(
  entry: GuidelineScoreEntry,
): entry is EvaluatedGuidelineScoreEntry {
  return entry.score !== null && entry.evaluation !== null;
}

/** `available` is false when the run produced no pauta scores at all. */
export type GuidelineScores = {
  process_id: string;
  available: boolean;
  entries: GuidelineScoreEntry[];
};

/**
 * Each candidate's evaluation against the pauta. A run that produced no pauta
 * scores answers `available: false`, not an error, so the caller can hide the
 * table; only successful answers are cached.
 */
export async function getGuidelineScores(process: EvaluationProcess): Promise<{
  ok: boolean;
  scores?: GuidelineScores;
  error?: string;
}> {
  const cached = guidelineScoresCache.get(process.id);
  if (cached) return { ok: true, scores: cached };
  const res = await fetch(`${processApiBase(process)}/guideline-scores`, {
    credentials: "include",
  });
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  const scores = (await res.json()) as GuidelineScores;
  guidelineScoresCache.set(process.id, scores);
  return { ok: true, scores };
}

/** Gemini's reading of why an applicant landed where they did. */
export type ApplicantNarrative = {
  summary: string;
  strengths: string[];
  gaps: string[];
};

export type ApplicantExplanation = {
  cv_id: number;
  full_name: string;
  rank: number;
  applicant_count: number;
  narrative: ApplicantNarrative;
};

/**
 * Why an applicant got their place in the engine ranking. The first request
 * may take a while (the backend generates it with Gemini and stores it); later
 * ones are served from the bucket, and from this cache within the session.
 */
export async function getApplicantExplanation(
  process: EvaluationProcess,
  cvId: number,
): Promise<{
  ok: boolean;
  explanation?: ApplicantExplanation;
  error?: string;
}> {
  const key = `${process.id}:${cvId}`;
  const cached = explanationCache.get(key);
  if (cached) return { ok: true, explanation: cached };
  const res = await fetch(
    `${processApiBase(process)}/results/${encodeURIComponent(String(cvId))}/explanation`,
    { credentials: "include" },
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  const explanation = (await res.json()) as ApplicantExplanation;
  explanationCache.set(key, explanation);
  return { ok: true, explanation };
}

export type ApplicantProfile = {
  id: number;
  profile: { full_name: string | null; location: string | null };
  work_experience: {
    job_title: string | null;
    company: string | null;
    start_date: string | null;
    end_date: string | null;
    description: string | null;
  }[];
  education: {
    level: string | null;
    degree: string | null;
    institution: string | null;
    field_of_study: string | null;
    graduation_date: string | null;
  }[];
  certifications: {
    name: string | null;
    institution: string | null;
    hours: number | null;
    year: number | null;
  }[];
};

/** One applicant's parsed CV, keyed by the `cv_id` of the results. */
export async function getApplicantProfile(
  process: EvaluationProcess,
  cvId: number | string,
): Promise<{ ok: boolean; applicant?: ApplicantProfile; error?: string }> {
  const key = `${process.id}:${cvId}`;
  const cached = applicantCache.get(key);
  if (cached) return { ok: true, applicant: cached };
  const res = await fetch(
    `${processApiBase(process)}/applicants/${encodeURIComponent(String(cvId))}`,
    { credentials: "include" },
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  const applicant = (await res.json()) as ApplicantProfile;
  applicantCache.set(key, applicant);
  return { ok: true, applicant };
}
