import logging
from collections.abc import Iterable

log = logging.getLogger("coverage")

EXPLICIT_WEIGHT = 1.0
ESSENTIAL_WEIGHT = 0.6
OPTIONAL_WEIGHT = 0.3


def extract_job_profile_skill_weights(job_profile: dict) -> dict[str, float]:

    enriched_data = job_profile["enriched_data"]

    weights: dict[str, float] = {}

    for skill in enriched_data["explicitSkills"]:

        uri = skill["conceptUri"]
        weights[uri] = max(weights.get(uri, 0.0), EXPLICIT_WEIGHT)

    for skill in enriched_data["inferredSkills"]["skills"]:

        uri = skill["skillUri"]

        if skill["relationType"] == "ESSENTIAL":

            weights[uri] = max(weights.get(uri, 0.0), ESSENTIAL_WEIGHT)

        else:

            weights[uri] = max(weights.get(uri, 0.0), OPTIONAL_WEIGHT)

    return weights


def extract_cv_skill_uris(cv: dict) -> set[str]:

    uris: set[str] = set()

    for experience_data in cv["enriched_data"]:

        for skill in experience_data["explicitSkills"]:
            uris.add(skill["conceptUri"])

        for skill in experience_data["inferredSkills"]["skills"]:
            uris.add(skill["skillUri"])

    return uris


def coverage_score(
    job_skill_weights: dict[str, float], cv_skill_uris: set[str]
) -> float:
    """Share of the job profile's skill weight that the CV covers."""

    total_weight = sum(job_skill_weights.values())

    if not total_weight:
        # Enrichment can leave a job profile with no ESCO skills at all (no
        # occupation matched and nothing inferred); nothing to cover then.
        log.warning("job profile has no ESCO skill weights; coverage is 0 for every CV")
        return 0.0

    covered_weight = sum(
        weight for uri, weight in job_skill_weights.items() if uri in cv_skill_uris
    )

    return covered_weight / total_weight


def main(job_profile: dict, cvs: Iterable[dict]) -> dict[int, float]:
    """Score the enriched CVs by how much of the enriched job profile's ESCO
    skill weight each one covers. Returns {cv_id: score}, ordered by descending
    score.

    `cvs` is consumed once, so it may be a generator; only each CV's set of
    skill URIs is kept."""

    job_skill_weights = extract_job_profile_skill_weights(job_profile)

    cv_scores = {
        cv["id"]: coverage_score(job_skill_weights, extract_cv_skill_uris(cv))
        for cv in cvs
    }

    return dict(sorted(cv_scores.items(), key=lambda item: item[1], reverse=True))
