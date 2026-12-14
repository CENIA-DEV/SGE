from collections.abc import Iterable

import bm25s


def build_documents(cvs: Iterable[dict]) -> tuple[list[dict], list[int]]:
    """One BM25 document per work experience, plus the id of every CV seen.

    Both are collected in a single pass because `cvs` may be a generator that
    can only be consumed once. Applicants without work experience contribute no
    documents but are still listed in `cv_ids`, so they get a score of 0.0."""

    documents = []
    cv_ids = []

    for cv in cvs:

        cv_ids.append(cv["id"])

        for experience in cv["work_experience"]:

            indexable_experience = (
                experience["job_title"] + ". " + experience["description"]
            )

            documents.append(
                {
                    "cv_id": cv["id"],
                    "document": indexable_experience,
                }
            )

    return documents, cv_ids


def top_k_mean_score(scores: list[float], k: int) -> float:

    if not scores:
        return 0.0

    if k > len(scores):

        top_scores = sorted(scores, reverse=True)

    else:

        top_scores = sorted(scores, reverse=True)[:k]

    return sum(top_scores) / len(top_scores)


def rank_by_cv(
    documents_ranking: list[dict], cv_ids: list[int], k: int = 3
) -> dict[int, float]:
    """Aggregate per-experience scores into one score per CV, returned as a
    dict ordered by descending score (so rank is the position)."""

    # Seed with every CV so applicants without work experience — which
    # contribute no documents — still appear, scoring 0.0.
    scores_by_cv: dict[int, list[float]] = {cv_id: [] for cv_id in cv_ids}

    for document_result in documents_ranking:
        scores_by_cv.setdefault(document_result["cv_id"], []).append(
            document_result["score"]
        )

    cv_scores = {
        cv_id: top_k_mean_score(scores, k) for cv_id, scores in scores_by_cv.items()
    }

    return dict(sorted(cv_scores.items(), key=lambda item: item[1], reverse=True))


def main(job_profile: dict, cvs: Iterable[dict], top_k: int = 3) -> dict[int, float]:
    """Score the CVs against the job profile with BM25 over the work-experience
    text. Returns {cv_id: score}, ordered by descending score.

    `cvs` is consumed once, so it may be a generator streaming the CVs from
    wherever they are stored."""

    bm25_documents, cv_ids = build_documents(cvs)

    # No CV has work experience, so there is nothing to index.
    if not bm25_documents:
        return rank_by_cv([], cv_ids, k=top_k)

    bm25_corpus = [document["document"] for document in bm25_documents]

    retriever = bm25s.BM25(corpus=bm25_documents)
    retriever.index(bm25s.tokenize(bm25_corpus))

    query = job_profile["job_title"] + ". " + job_profile["description"]

    results, scores = retriever.retrieve(bm25s.tokenize(query), k=len(bm25_documents))

    documents_ranking = []
    for document, score in zip(results[0], scores[0]):
        documents_ranking.append(
            {
                "cv_id": document["cv_id"],
                "score": float(score),
            }
        )

    return rank_by_cv(documents_ranking, cv_ids, k=top_k)
