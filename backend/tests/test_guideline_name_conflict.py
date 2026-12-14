"""Telling a duplicate guideline name apart from other integrity errors."""

from sqlalchemy.exc import IntegrityError

from app.api.routers.guidelines.helpers import _is_name_conflict


class _AdaptedError(Exception):
    """Shaped like SQLAlchemy's asyncpg adapter error: SQLSTATE, no constraint."""

    def __init__(self, message: str, sqlstate: str):
        super().__init__(message)
        self.sqlstate = self.pgcode = sqlstate


def _integrity_error(message: str, sqlstate: str) -> IntegrityError:
    return IntegrityError("INSERT ...", {}, _AdaptedError(message, sqlstate))


def test_unique_violation_on_a_name_index_is_a_conflict():
    error = _integrity_error(
        'duplicate key value violates unique constraint "uq_guideline_creator_name"',
        "23505",
    )
    assert _is_name_conflict(error)


def test_unique_violation_on_another_index_is_not():
    error = _integrity_error(
        'duplicate key value violates unique constraint "guideline_pkey"', "23505"
    )
    assert not _is_name_conflict(error)


def test_other_errors_mentioning_the_index_are_not():
    error = _integrity_error(
        'null value in column "name" violates "uq_guideline_system_name"', "23502"
    )
    assert not _is_name_conflict(error)
