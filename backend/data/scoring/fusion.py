from collections.abc import Iterable


def full_names_from_cvs(cvs: Iterable[dict]) -> dict[int, str]:
    """{cv_id: full_name} from the CVs, so the results carry each applicant's
    name without storing it anywhere else."""

    return {cv["id"]: cv["profile"]["full_name"] for cv in cvs}


def reciprocal_rank_fusion(
    *rankings: dict[int, float], k: int = 60
) -> dict[int, float]:
    """Fuse any number of rankings with Reciprocal Rank Fusion.

    Each ranking is a dict ordered by descending score, so an item's rank is its
    position. Returns {cv_id: fusion_score}, ordered by descending score."""

    fusion_scores: dict[int, float] = {}

    for ranking in rankings:

        for rank, cv_id in enumerate(ranking, start=1):
            fusion_scores[cv_id] = fusion_scores.get(cv_id, 0.0) + 1 / (k + rank)

    return dict(sorted(fusion_scores.items(), key=lambda item: item[1], reverse=True))


def _with_ranks(ranking: dict[int, float]) -> dict[int, dict]:
    """{cv_id: score} ordered by score -> {cv_id: {"rank", "score"}}."""

    return {
        cv_id: {"rank": rank, "score": score}
        for rank, (cv_id, score) in enumerate(ranking.items(), start=1)
    }


def build_results(
    lexical: dict[int, float],
    semantic: dict[int, float],
    coverage: dict[int, float],
    fused: dict[int, float],
    full_names: dict[int, str],
) -> list[dict]:
    """One entry per candidate, ordered by fused rank, carrying the rank and
    score from each scoring system plus the final fusion score."""

    lexical_ranked = _with_ranks(lexical)
    semantic_ranked = _with_ranks(semantic)
    coverage_ranked = _with_ranks(coverage)

    return [
        {
            "rank": rank,
            "cv_id": cv_id,
            "full_name": full_names[cv_id],
            "fusion_score": fusion_score,
            "lexical": lexical_ranked[cv_id],
            "semantic": semantic_ranked[cv_id],
            "coverage": coverage_ranked[cv_id],
        }
        for rank, (cv_id, fusion_score) in enumerate(fused.items(), start=1)
    ]


def main(
    lexical: dict[int, float],
    semantic: dict[int, float],
    coverage: dict[int, float],
    full_names: dict[int, str],
) -> list[dict]:
    """Fuse the three score rankings and return the ordered candidate list, one
    entry per applicant with every system's rank and score. Storing it is the
    caller's job."""

    fused = reciprocal_rank_fusion(lexical, semantic, coverage)

    return build_results(lexical, semantic, coverage, fused, full_names)
