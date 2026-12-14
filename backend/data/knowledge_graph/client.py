import os

from neo4j import Driver, GraphDatabase


class Neo4jClient:
    def __init__(
        self,
        uri: str,
        username: str,
        password: str,
        database: str = "neo4j",
    ) -> None:
        self._driver: Driver = GraphDatabase.driver(
            uri,
            auth=(username, password),
        )
        self.database = database

    def verify_connectivity(self) -> None:
        self._driver.verify_connectivity()

    def execute(
        self,
        query: str,
        parameters: dict[str, object] | None = None,
    ) -> list[dict[str, object]]:

        records, _, _ = self._driver.execute_query(
            query,
            parameters_=parameters or {},
            database_=self.database,
        )

        return [record.data() for record in records]

    def close(self) -> None:
        self._driver.close()

    def __enter__(self) -> "Neo4jClient":
        self.verify_connectivity()
        return self

    def __exit__(
        self,
        exc_type: object,
        exc_value: object,
        traceback: object,
    ) -> None:
        self.close()


def client_from_env() -> Neo4jClient:
    """Build a client from NEO4J_DATABASE_URL / _USER / _PASSWORD, raising a
    clear error when one is missing."""

    values = {}

    for name in (
        "NEO4J_DATABASE_URL",
        "NEO4J_DATABASE_USER",
        "NEO4J_DATABASE_PASSWORD",
    ):

        value = os.getenv(name)

        if not value:
            raise RuntimeError(f"{name} is not set; it is needed to reach Neo4j.")

        values[name] = value

    return Neo4jClient(
        uri=values["NEO4J_DATABASE_URL"],
        username=values["NEO4J_DATABASE_USER"],
        password=values["NEO4J_DATABASE_PASSWORD"],
    )
