import os

import pandas as pd
from alive_progress import alive_bar
from dotenv import load_dotenv
from utils.embeddings import embed_texts

from .client import Neo4jClient, client_from_env
from .queries import (
    ESSENTIAL_RELATION_QUERY,
    ISCO_GROUPS_QUERY,
    ISCO_HIERARCHY_QUERY,
    OCCUPATIONS_DESCRIPTION_FULLTEXT_INDEX_QUERY,
    OCCUPATIONS_EMBEDDINGS_INDEX_QUERY,
    OCCUPATIONS_QUERY,
    OCCUPATIONS_TITLE_FULLTEXT_INDEX_QUERY,
    OPTIONAL_RELATION_QUERY,
    SKILL_GROUPS_QUERY,
    SKILLS_DESCRIPTION_FULLTEXT_INDEX_QUERY,
    SKILLS_EMBEDDINGS_INDEX_QUERY,
    SKILLS_HIERARCHY_QUERY,
    SKILLS_QUERY,
    SKILLS_RELATIONS_QUERY,
    SKILLS_TITLE_FULLTEXT_INDEX_QUERY,
)

load_dotenv()

PATH_TO_FILES = os.path.join(os.getcwd(), "ESCO")


def load_dataframe(
    client: Neo4jClient,
    dataframe: pd.DataFrame,
    query: str,
) -> None:

    records = dataframe.to_dict(orient="records")

    client.execute(query, parameters={"rows": records})


def load_skills(client: Neo4jClient) -> None:

    skills_df = pd.read_csv(os.path.join(PATH_TO_FILES, "skills_es.csv"), dtype=str)

    skills = skills_df[
        [
            "conceptUri",
            "preferredLabel",
            "altLabels",
            "skillType",
            "reuseLevel",
            "description",
        ]
    ]

    skills = (
        skills.dropna(subset=["conceptUri"])
        .drop_duplicates(subset=["conceptUri"])
        .where(pd.notna(skills), None)
    )

    skills["descriptionEmbedding"] = embed_texts(skills["description"].tolist())

    load_dataframe(client, skills, SKILLS_QUERY)


def load_skill_groups(client: Neo4jClient) -> None:

    skill_groups_df = pd.read_csv(
        os.path.join(PATH_TO_FILES, "skillGroups_es.csv"), dtype=str
    )

    skill_groups = skill_groups_df[
        [
            "conceptUri",
            "preferredLabel",
            "code",
            "description",
        ]
    ]

    skill_groups = (
        skill_groups.dropna(subset=["conceptUri"])
        .drop_duplicates(subset=["conceptUri"])
        .where(pd.notna(skill_groups), None)
    )

    load_dataframe(client, skill_groups, SKILL_GROUPS_QUERY)


def load_skills_relations(client: Neo4jClient) -> None:

    skills_relations_df = pd.read_csv(
        os.path.join(PATH_TO_FILES, "skillSkillRelations_es.csv"), dtype=str
    )

    skills_relations = skills_relations_df[
        [
            "originalSkillUri",
            "originalSkillType",
            "relatedSkillType",
            "relatedSkillUri",
            "relationType",
        ]
    ]

    skills_relations = skills_relations.dropna(
        subset=[
            "originalSkillUri",
            "relatedSkillUri",
            "relationType",
        ]
    ).drop_duplicates()

    load_dataframe(client, skills_relations, SKILLS_RELATIONS_QUERY)

    skills_broader_relations_df = pd.read_csv(
        os.path.join(PATH_TO_FILES, "broaderRelationsSkillPillar_es.csv"), dtype=str
    )

    skills_broader_relations = skills_broader_relations_df[
        [
            "conceptUri",
            "broaderUri",
        ]
    ]

    skills_broader_relations = (
        skills_broader_relations.dropna(subset=["conceptUri", "broaderUri"])
        .drop_duplicates()
        .where(pd.notna(skills_broader_relations), None)
    )

    load_dataframe(client, skills_broader_relations, SKILLS_HIERARCHY_QUERY)


def load_occupations(client: Neo4jClient) -> None:

    occupations_df = pd.read_csv(
        os.path.join(PATH_TO_FILES, "occupations_es.csv"), dtype=str
    )

    occupations = occupations_df[
        [
            "conceptUri",
            "preferredLabel",
            "altLabels",
            "iscoGroup",
            "code",
            "description",
        ]
    ]

    occupations = (
        occupations.dropna(subset=["conceptUri"])
        .drop_duplicates(subset=["conceptUri"])
        .where(pd.notna(occupations), None)
    )

    occupations["descriptionEmbedding"] = embed_texts(
        occupations["description"].tolist()
    )

    load_dataframe(client, occupations, OCCUPATIONS_QUERY)


def load_isco_groups(client: Neo4jClient) -> None:

    isco_groups_df = pd.read_csv(
        os.path.join(PATH_TO_FILES, "ISCOGroups_es.csv"), dtype=str
    )

    isco_groups = isco_groups_df[
        [
            "conceptUri",
            "code",
            "preferredLabel",
        ]
    ]

    isco_groups = (
        isco_groups.dropna(subset=["conceptUri"])
        .drop_duplicates(subset=["conceptUri"])
        .where(pd.notna(isco_groups), None)
    )

    load_dataframe(client, isco_groups, ISCO_GROUPS_QUERY)


def load_occupations_relations(client: Neo4jClient) -> None:

    occupations_relations_df = pd.read_csv(
        os.path.join(PATH_TO_FILES, "broaderRelationsOccPillar_es.csv"), dtype=str
    )

    occupations_relations = occupations_relations_df[
        [
            "conceptUri",
            "broaderUri",
        ]
    ]

    occupations_relations = (
        occupations_relations.dropna().drop_duplicates().where(pd.notna, None)
    )

    load_dataframe(client, occupations_relations, ISCO_HIERARCHY_QUERY)


def load_occupation_skill_relations(client: Neo4jClient) -> None:

    occupation_skills_df = pd.read_csv(
        os.path.join(PATH_TO_FILES, "occupationSkillRelations_es.csv"), dtype=str
    )

    occupation_skills = occupation_skills_df[
        [
            "occupationUri",
            "skillUri",
            "relationType",
        ]
    ]

    occupation_skills = occupation_skills.dropna().drop_duplicates()

    essential = occupation_skills[occupation_skills["relationType"] == "essential"]

    optional = occupation_skills[occupation_skills["relationType"] == "optional"]

    load_dataframe(
        client,
        essential,
        ESSENTIAL_RELATION_QUERY,
    )

    load_dataframe(
        client,
        optional,
        OPTIONAL_RELATION_QUERY,
    )


if __name__ == "__main__":

    client = client_from_env()

    with alive_bar(13, title="Loading ESCO data into Neo4j") as bar:

        # Load skills
        load_skills(client)
        bar()

        # Load skill groups
        load_skill_groups(client)
        bar()

        # Load skills relations
        load_skills_relations(client)
        bar()

        # Load occupations
        load_occupations(client)
        bar()

        # Load ISCO groups
        load_isco_groups(client)
        bar()

        # Load occupations relations
        load_occupations_relations(client)
        bar()

        # Load occupation-skill relations
        load_occupation_skill_relations(client)
        bar()

        # Create occupation fulltext indexes
        client.execute(OCCUPATIONS_TITLE_FULLTEXT_INDEX_QUERY)
        bar()
        client.execute(OCCUPATIONS_DESCRIPTION_FULLTEXT_INDEX_QUERY)
        bar()

        # Create occupation embeddings index
        client.execute(OCCUPATIONS_EMBEDDINGS_INDEX_QUERY)
        bar()

        # Create skill fulltext indexes
        client.execute(SKILLS_TITLE_FULLTEXT_INDEX_QUERY)
        bar()
        client.execute(SKILLS_DESCRIPTION_FULLTEXT_INDEX_QUERY)
        bar()

        # Create skill embeddings index
        client.execute(SKILLS_EMBEDDINGS_INDEX_QUERY)
        bar()
