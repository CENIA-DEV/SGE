import type { GuidelineScoreEntry } from "@/lib/api";

/**
 * Dense ranking by score: ties share a place and the next distinct score
 * takes the following number (20, 20, 12, 0 → 1, 1, 2, 3), never the row's
 * position in the list. Applicants without a score get no place.
 */
export function densePlaces(entries: GuidelineScoreEntry[]) {
  const distinct = [
    ...new Set(
      entries.flatMap((entry) => (entry.score === null ? [] : [entry.score])),
    ),
  ].sort((a, b) => b - a);
  const placeOf = new Map(distinct.map((score, index) => [score, index + 1]));
  const places = new Map<number, number>();
  for (const entry of entries) {
    if (entry.score !== null)
      places.set(entry.cv_id, placeOf.get(entry.score)!);
  }
  return places;
}

/** The name the pauta evaluation found, or the applicant number without one. */
export function candidateName(entry: GuidelineScoreEntry) {
  return entry.evaluation?.candidate_name || `Postulante ${entry.cv_id}`;
}

export function formatPoints(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
