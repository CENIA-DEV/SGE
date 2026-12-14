FULLTEXT_SEARCH_QUERY = """
CALL db.index.fulltext.queryNodes($index_name, $search_text)
YIELD node, score
RETURN node.conceptUri AS conceptUri, node.preferredLabel AS prefLabel, score
ORDER BY score DESC
LIMIT $limit
"""

# Uses the vector index procedure, supported by every Neo4j version that has
# vector indexes, and takes the index name as a parameter so the same query
# serves both the skill and the occupation index.
VECTOR_SEARCH_QUERY = """
CALL db.index.vector.queryNodes($index_name, $limit, $embedding)
YIELD node, score
RETURN node.conceptUri AS conceptUri, node.preferredLabel AS prefLabel, score
ORDER BY score DESC
"""

INFERRED_SKILLS_FROM_OCCUPATIONS_QUERY = """
UNWIND $occupation_uris AS occupationUri
MATCH (occupation:Occupation {conceptUri: occupationUri})-[relation:ESSENTIAL|OPTIONAL]->(skill:Skill)
RETURN
    occupation.conceptUri AS occupationUri,
    occupation.preferredLabel AS occupationLabel,
    type(relation) AS relationType,
    skill.conceptUri AS skillUri,
    skill.preferredLabel AS skillLabel,
    skill.description AS skillDescription
ORDER BY occupationLabel, relationType, skillLabel
"""
