import type {
  ApplicantExplanation,
  ApplicantProfile,
  EvaluationResults,
  GuidelineScores,
} from "./evaluation-results";

// In-memory caches for a finished run's output, keyed by process id. A run's
// results don't change until the process is evaluated again, so going to an
// applicant's profile and back doesn't refetch them. Cleared on full reload.
export const resultsCache = new Map<string, EvaluationResults>();
export const guidelineScoresCache = new Map<string, GuidelineScores>();
export const applicantCache = new Map<string, ApplicantProfile>();
export const explanationCache = new Map<string, ApplicantExplanation>();

export function invalidateRunCache(processId: string) {
  resultsCache.delete(processId);
  guidelineScoresCache.delete(processId);
  for (const key of applicantCache.keys()) {
    if (key.startsWith(`${processId}:`)) applicantCache.delete(key);
  }
  for (const key of explanationCache.keys()) {
    if (key.startsWith(`${processId}:`)) explanationCache.delete(key);
  }
}
