from collections.abc import Iterable

from dotenv import load_dotenv
from sentence_transformers import util
from utils.embeddings import embed_text

load_dotenv()


def build_cvs_embeddings(cvs: Iterable[dict]) -> tuple[list[dict], list[int]]:
    """One embedding per work experience, plus the id of every CV seen.

    Both are collected in a single pass because `cvs` may be a generator that
    can only be consumed once. Applicants without work experience contribute no
    embeddings but are still listed in `cv_ids`, so they get a score of 0.0."""

    cvs_embeddings = []
    cv_ids = []

    for cv in cvs:

        cv_ids.append(cv["id"])

        for experience in cv["work_experience"]:

            indexable_experience = (
                experience["job_title"] + ". " + experience["description"]
            )

            cvs_embeddings.append(
                {
                    "cv_id": cv["id"],
                    "embedding": embed_text(indexable_experience),
                }
            )

    return cvs_embeddings, cv_ids


def top_k_mean_score(scores: list[float], k: int) -> float:

    if not scores:
        return 0.0

    if k > len(scores):

        top_scores = sorted(scores, reverse=True)

    else:

        top_scores = sorted(scores, reverse=True)[:k]

    return sum(top_scores) / len(top_scores)


def rank_by_cv(
    embeddings_ranking: list[dict], cv_ids: list[int], k: int = 3
) -> dict[int, float]:
    """Aggregate per-experience similarities into one score per CV, returned as
    a dict ordered by descending score (so rank is the position)."""

    # Seed with every CV so applicants without work experience — which
    # contribute no embeddings — still appear, scoring 0.0.
    scores_by_cv: dict[int, list[float]] = {cv_id: [] for cv_id in cv_ids}

    for embedding_result in embeddings_ranking:
        scores_by_cv.setdefault(embedding_result["cv_id"], []).append(
            embedding_result["score"]
        )

    cv_scores = {
        cv_id: top_k_mean_score(scores, k) for cv_id, scores in scores_by_cv.items()
    }

    return dict(sorted(cv_scores.items(), key=lambda item: item[1], reverse=True))


def main(job_profile: dict, cvs: Iterable[dict], top_k: int = 3) -> dict[int, float]:
    """Score the CVs against the job profile by cosine similarity of
    work-experience embeddings. Returns {cv_id: score}, ordered by descending
    score.

    `cvs` is consumed once, so it may be a generator streaming the CVs from
    wherever they are stored."""

    cvs_embeddings, cv_ids = build_cvs_embeddings(cvs)

    # No CV has work experience, so there is nothing to compare against.
    if not cvs_embeddings:
        return rank_by_cv([], cv_ids, k=top_k)

    job_profile_embedding = embed_text(
        job_profile["job_title"] + ". " + job_profile["description"]
    )

    similarity_scores = util.cos_sim(
        [cv["embedding"] for cv in cvs_embeddings], job_profile_embedding
    )

    embeddings_ranking = []
    for cv, score in zip(cvs_embeddings, similarity_scores.flatten().tolist()):
        embeddings_ranking.append(
            {
                "cv_id": cv["cv_id"],
                "score": float(score),
            }
        )

    return rank_by_cv(embeddings_ranking, cv_ids, k=top_k)
