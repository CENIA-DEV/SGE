# NODES #

SKILLS_QUERY = """
UNWIND $rows AS row

MERGE (skill:Skill {
    conceptUri: row.conceptUri
})

SET
    skill.preferredLabel = row.preferredLabel,
    skill.altLabels = row.altLabels,
    skill.skillType = row.skillType,
    skill.reuseLevel = row.reuseLevel,
    skill.description = row.description,
    skill.descriptionEmbedding = row.descriptionEmbedding,
    skill.name = row.preferredLabel
"""

SKILL_GROUPS_QUERY = """
UNWIND $rows AS row

MERGE (group:Skill:SkillGroup {
    conceptUri: row.conceptUri
})

SET
    group.preferredLabel = row.preferredLabel,
    group.code = row.code,
    group.description = row.description,
    group.name = row.preferredLabel
"""

OCCUPATIONS_QUERY = """
UNWIND $rows AS row

MERGE (occupation:Occupation {
    conceptUri: row.conceptUri
})

SET
    occupation.preferredLabel = row.preferredLabel,
    occupation.altLabels = row.altLabels,
    occupation.iscoGroup = row.iscoGroup,
    occupation.code = row.code,
    occupation.description = row.description,
    occupation.descriptionEmbedding = row.descriptionEmbedding,
    occupation.name = row.preferredLabel
"""

ISCO_GROUPS_QUERY = """
UNWIND $rows AS row

MERGE (group:ISCOGroup {
    conceptUri: row.conceptUri
})

SET
    group.code = row.code,
    group.preferredLabel = row.preferredLabel,
    group.name = row.preferredLabel
"""

# RELATIONS #

SKILLS_RELATIONS_QUERY = """
UNWIND $rows AS row

MATCH (original:Skill {
    conceptUri: row.originalSkillUri
})

MATCH (related:Skill {
    conceptUri: row.relatedSkillUri
})

MERGE (original)-[relation1:RELATED_TO {relationType: row.relationType}]->(related)

SET
    relation1.originalSkillType = row.originalSkillType,
    relation1.relatedSkillType = row.relatedSkillType;
"""

SKILLS_HIERARCHY_QUERY = """
UNWIND $rows AS row

MATCH (specific:Skill {
    conceptUri: row.conceptUri
})

MATCH (broader:Skill {
    conceptUri: row.broaderUri
})

MERGE (broader)-[:BROADER_THAN]->(specific)
"""

ESSENTIAL_RELATION_QUERY = """
UNWIND $rows AS row

MATCH (occupation:Occupation {
    conceptUri: row.occupationUri
})

MATCH (skill:Skill {
    conceptUri: row.skillUri
})

MERGE (occupation)-[:ESSENTIAL]->(skill)
"""

OPTIONAL_RELATION_QUERY = """
UNWIND $rows AS row

MATCH (occupation:Occupation {
    conceptUri: row.occupationUri
})

MATCH (skill:Skill {
    conceptUri: row.skillUri
})

MERGE (occupation)-[:OPTIONAL]->(skill)
"""

ISCO_HIERARCHY_QUERY = """
UNWIND $rows AS row

MATCH (specific:ISCOGroup {
    conceptUri: row.conceptUri
})

MATCH (broader:ISCOGroup {
    conceptUri: row.broaderUri
})

MERGE (broader)-[:BROADER_THAN]->(specific)
"""

# INDEXES #

OCCUPATIONS_TITLE_FULLTEXT_INDEX_QUERY = """
CREATE FULLTEXT INDEX occupation_title_search IF NOT EXISTS
FOR (o:Occupation)
ON EACH [
    o.preferredLabel,
    o.altLabels
]
"""

OCCUPATIONS_DESCRIPTION_FULLTEXT_INDEX_QUERY = """
CREATE FULLTEXT INDEX occupation_description_search IF NOT EXISTS
FOR (o:Occupation)
ON EACH [
    o.description
]
"""

OCCUPATIONS_EMBEDDINGS_INDEX_QUERY = """
CREATE VECTOR INDEX occupation_embedding IF NOT EXISTS
FOR (occupation:Occupation)
ON occupation.descriptionEmbedding
OPTIONS {
    indexConfig: {
        `vector.dimensions`: 1024,
        `vector.similarity_function`: "cosine"
    }
};
"""

SKILLS_TITLE_FULLTEXT_INDEX_QUERY = """
CREATE FULLTEXT INDEX skill_title_search IF NOT EXISTS
FOR (s:Skill)
ON EACH [
    s.preferredLabel,
    s.altLabels
]
"""

SKILLS_DESCRIPTION_FULLTEXT_INDEX_QUERY = """
CREATE FULLTEXT INDEX skill_description_search IF NOT EXISTS
FOR (s:Skill)
ON EACH [
    s.description
]
"""

SKILLS_EMBEDDINGS_INDEX_QUERY = """
CREATE VECTOR INDEX skill_embedding IF NOT EXISTS
FOR (skill:Skill)
ON skill.descriptionEmbedding
OPTIONS {
    indexConfig: {
        `vector.dimensions`: 1024,
        `vector.similarity_function`: "cosine"
    }
};
"""
