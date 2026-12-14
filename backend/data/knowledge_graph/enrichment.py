import re
from collections.abc import Iterable

from dotenv import load_dotenv
from utils.embeddings import embed_text

from .client import Neo4jClient, client_from_env
from .search_queries import (
    FULLTEXT_SEARCH_QUERY,
    INFERRED_SKILLS_FROM_OCCUPATIONS_QUERY,
    VECTOR_SEARCH_QUERY,
)

load_dotenv()


def replace_lucene_special_characters(text: str) -> str:
    special_chars = r'([+\-!(){}\[\]^"~*?:\\/]|&&|\|\|)'
    return re.sub(special_chars, r"\\\1", text)


def fulltext_search(
    client: Neo4jClient,
    search_text: str,
    index_name: str,
    limit: int = 10,
) -> list[dict]:

    result = client.execute(
        FULLTEXT_SEARCH_QUERY,
        parameters={
            "index_name": index_name,
            "search_text": replace_lucene_special_characters(search_text),
            "limit": limit,
        },
    )

    return result


def vector_search(
    client: Neo4jClient,
    embedding: list[float],
    index_name: str,
    limit: int = 10,
) -> list[dict]:

    result = client.execute(
        VECTOR_SEARCH_QUERY,
        parameters={"index_name": index_name, "embedding": embedding, "limit": limit},
    )

    return result


def reciprocal_rank_fusion(
    named_ranked_lists: dict[str, list[dict]],
    k: int = 60,
) -> list[dict]:

    fused_by_uri = {}

    for name, ranked_list in named_ranked_lists.items():

        for rank, result in enumerate(ranked_list, start=1):

            concept_uri = result["conceptUri"]
            candidate = fused_by_uri.setdefault(
                concept_uri,
                {
                    "conceptUri": concept_uri,
                    "prefLabel": result["prefLabel"],
                    "fusionScore": 0,
                    "source": {},
                },
            )

            candidate["fusionScore"] += 1 / (k + rank)
            candidate["source"][f"{name}_Score"] = result["score"]
            candidate["source"][f"{name}_Rank"] = rank

    fused_results = list(fused_by_uri.values())

    fused_results.sort(key=lambda x: x["fusionScore"], reverse=True)

    for rank, result in enumerate(fused_results, start=1):
        result["rank"] = rank

    return fused_results


def occupation_hybrid_search(
    client: Neo4jClient,
    job_title: str,
    job_description: str,
    index_name: str,
    description_index_name: str,
    vector_index_name: str,
    limit: int = 10,
):

    # The description is optional, and an empty Lucene query is rejected.
    job_description = job_description or ""

    # Perform full-text search (job title)
    fulltext_title_results = fulltext_search(client, job_title, index_name, limit)

    # Perform full-text search (job description), skipped when there is none
    fulltext_description_results = (
        fulltext_search(client, job_description, description_index_name, limit)
        if job_description
        else []
    )

    # Generate embedding for the semantic search text
    embedding = embed_text(job_description)

    # Perform vector search (skip if there was no text to embed)
    vector_results = (
        vector_search(client, embedding, vector_index_name, limit) if embedding else []
    )

    # Combine results using Reciprocal Rank Fusion
    fused_results = reciprocal_rank_fusion(
        {
            "fulltext": fulltext_title_results,
            "fulltextDescription": fulltext_description_results,
            "vector": vector_results,
        }
    )

    return fused_results


def skill_hybrid_search(
    client: Neo4jClient,
    skill_title: str,
    job_description: str,
    index_name: str,
    vector_index_name: str,
    limit: int = 10,
):

    # Perform full-text search (job title)
    fulltext_title_results = fulltext_search(client, skill_title, index_name, limit)

    # Generate embedding for the semantic search text (description is optional)
    embedding = embed_text(skill_title + ". " + (job_description or ""))

    # Perform vector search (skip if there was no text to embed)
    vector_results = (
        vector_search(client, embedding, vector_index_name, limit) if embedding else []
    )

    # Combine results using Reciprocal Rank Fusion
    fused_results = reciprocal_rank_fusion(
        {
            "fulltext": fulltext_title_results,
            "vector": vector_results,
        }
    )

    return fused_results


def translate_occupation(
    client: Neo4jClient,
    occupation_title: str,
    occupation_description: str | None = None,
    limit: int = 10,
) -> list[dict]:

    return occupation_hybrid_search(
        client,
        occupation_title,
        occupation_description,
        "occupation_title_search",
        "occupation_description_search",
        "occupation_embedding",
        limit,
    )


def translate_skill(
    client: Neo4jClient,
    skill_title: str,
    experience_description: str | None = None,
    limit: int = 10,
) -> list[dict]:

    return skill_hybrid_search(
        client,
        skill_title,
        experience_description,
        "skill_title_search",
        "skill_embedding",
        limit,
    )


def get_skills_by_occupation(
    client: Neo4jClient,
    occupation_uri: str,
) -> list[dict]:

    return client.execute(
        INFERRED_SKILLS_FROM_OCCUPATIONS_QUERY,
        parameters={"occupation_uris": [occupation_uri]},
    )


def summarize_inferred_skills(
    inferred_skill_rows: list[dict],
    occupation_candidate: dict,
) -> list[dict]:
    """One entry per distinct skill of the detected occupation. The occupation
    itself is stored once, as `detectedOccupation`, not repeated per skill."""

    skills_by_uri = {}
    relation_priority = {"ESSENTIAL": 0, "OPTIONAL": 1}
    relation_weights = {"ESSENTIAL": 1.0, "OPTIONAL": 0.6}

    for row in inferred_skill_rows:
        relation_type = row["relationType"]
        skill_uri = row["skillUri"]
        score = occupation_candidate["fusionScore"] * relation_weights[relation_type]

        skill = skills_by_uri.setdefault(
            skill_uri,
            {
                "skillUri": skill_uri,
                "skillLabel": row["skillLabel"],
                "skillDescription": row["skillDescription"],
                "relationType": relation_type,
                "score": score,
            },
        )

        if relation_priority[relation_type] < relation_priority[skill["relationType"]]:
            skill["relationType"] = relation_type

        skill["score"] = max(skill["score"], score)

    skills = list(skills_by_uri.values())
    skills.sort(
        key=lambda skill: (
            relation_priority[skill["relationType"]],
            -skill["score"],
            skill["skillLabel"],
        )
    )

    return skills


def inferred_skills_extraction(
    client: Neo4jClient,
    occupation_title: str,
    occupation_description: str | None = None,
    translator_limit: int = 10,
) -> dict:

    occupation_candidates = translate_occupation(
        client,
        occupation_title,
        occupation_description=occupation_description,
        limit=translator_limit,
    )

    # The title may not match any occupation in the ESCO graph, in which case
    # there is nothing to infer skills from.
    if not occupation_candidates:

        return {
            "detectedOccupation": None,
            "skills": [],
            "summary": {
                "total": 0,
                "essential": 0,
                "optional": 0,
            },
        }

    detected_occupation = occupation_candidates[0]

    inferred_skill_rows = get_skills_by_occupation(
        client,
        detected_occupation["conceptUri"],
    )

    skills = summarize_inferred_skills(inferred_skill_rows, detected_occupation)

    # `skills` is the only list: each entry's `relationType` tells essential
    # from optional, so separate per-relation copies would only duplicate it.
    essential_count = sum(skill["relationType"] == "ESSENTIAL" for skill in skills)

    # The title and description searched for are not repeated here: they are
    # already the experience's (or the job profile's) job_title and description.
    return {
        "detectedOccupation": detected_occupation,
        "skills": skills,
        "summary": {
            "total": len(skills),
            "essential": essential_count,
            "optional": len(skills) - essential_count,
        },
    }


def explicit_skills_translation(
    client: Neo4jClient,
    experience_description: str,
    explicit_skills: list[str],
    translator_limit: int = 10,
) -> list[dict]:

    translated_skills = []
    seen_uris = set()

    for skill in explicit_skills:

        skill_results = translate_skill(
            client, skill, experience_description, limit=translator_limit
        )

        # Different stated skills can translate to the same ESCO skill; keep it once.
        if skill_results and skill_results[0]["conceptUri"] not in seen_uris:
            seen_uris.add(skill_results[0]["conceptUri"])
            translated_skills.append(skill_results[0])

    return translated_skills


def extract_cv_context(parsed_cv: dict) -> list[dict]:

    return [
        {
            "job_title": experience["job_title"],
            "description": experience["description"],
            "skills": experience["skills"],
        }
        for experience in parsed_cv["work_experience"]
    ]


def extract_job_profile_context(parsed_job_profile: dict) -> dict:

    return {
        "job_title": parsed_job_profile["job_title"],
        "job_description": parsed_job_profile["description"],
        "skills": parsed_job_profile["required_skills"],
    }


def enrich_cv(
    client: Neo4jClient, cv: dict, translator_options_limit: int = 10
) -> dict:
    """Enrich one parsed CV against the ESCO graph.

    Returns a new dict — the parsed CV plus an `enriched_data` key holding, per
    work experience, the inferred (occupation-derived) and explicit (translated)
    ESCO skills. The input is not mutated."""

    enriched_experiences = []

    for experience in extract_cv_context(cv):

        cv_inferred_skills = inferred_skills_extraction(
            client,
            experience["job_title"],
            experience["description"],
            translator_limit=translator_options_limit,
        )

        cv_explicit_skills = explicit_skills_translation(
            client,
            experience["description"],
            experience["skills"],
            translator_limit=translator_options_limit,
        )

        enriched_experiences.append(
            {
                "experience": experience,
                "inferredSkills": cv_inferred_skills,
                "explicitSkills": cv_explicit_skills,
            }
        )

    return {**cv, "enriched_data": enriched_experiences}


def enrich_job_profile(
    client: Neo4jClient, job_profile: dict, translator_options_limit: int = 10
) -> dict:
    """Enrich the parsed job profile against the ESCO graph. Returns a new dict:
    the parsed profile plus an `enriched_data` key with its inferred and
    explicit ESCO skills."""

    job_profile_context = extract_job_profile_context(job_profile)

    job_profile_inferred_skills = inferred_skills_extraction(
        client,
        job_profile_context["job_title"],
        job_profile_context["job_description"],
        translator_limit=translator_options_limit,
    )

    job_profile_explicit_skills = explicit_skills_translation(
        client,
        job_profile_context["job_description"],
        job_profile_context["skills"],
        translator_limit=translator_options_limit,
    )

    return {
        **job_profile,
        "enriched_data": {
            "inferredSkills": job_profile_inferred_skills,
            "explicitSkills": job_profile_explicit_skills,
        },
    }


def main(
    parsed_cvs: Iterable[dict], parsed_job_profile: dict
) -> tuple[list[dict], dict]:
    """Enrich every parsed CV and the parsed job profile, connecting to Neo4j
    with the `NEO4J_DATABASE_*` environment variables.

    Returns (enriched_cvs, enriched_job_profile). Everything is kept in memory,
    which suits the local notebook; the GCP enrichment block instead calls
    `enrich_cv` per CV and stores each result as soon as it is ready."""

    client = client_from_env()

    try:
        enriched_cvs = [enrich_cv(client, cv) for cv in parsed_cvs]
        enriched_job_profile = enrich_job_profile(client, parsed_job_profile)

    finally:
        client.close()

    return enriched_cvs, enriched_job_profile
