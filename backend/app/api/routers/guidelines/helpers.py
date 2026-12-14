"""Lookups, permission checks and name-uniqueness rules for guidelines."""

from __future__ import annotations

import logging
import re
import uuid

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import EvaluationProcess, Guideline, User
from app.schemas.guideline import DRAFT_OBJECT_PATTERN
from app.services.access import can_edit_guideline, can_view_guideline

logger = logging.getLogger("app.guidelines")

_DRAFT_OBJECT_RE = re.compile(DRAFT_OBJECT_PATTERN)


async def guideline_process_counts(
    session: AsyncSession, guideline_ids: list[str]
) -> dict[str, int]:
    if not guideline_ids:
        return {}
    result = await session.execute(
        select(EvaluationProcess.guideline_id, func.count())
        .where(EvaluationProcess.guideline_id.in_(guideline_ids))
        .group_by(EvaluationProcess.guideline_id)
    )
    return {row[0]: int(row[1]) for row in result.all()}


async def _urls_referenced_elsewhere(
    session: AsyncSession, urls: set[str], *, exclude_id: str | None = None
) -> set[str]:
    """Of `urls`, those still pointed at by a guideline row.

    `exclude_id` skips one row — the one being deleted. Omit it to ask whether
    *any* guideline references the URL, as the draft-discard route does.
    """
    if not urls:
        return set()
    query = select(Guideline.url, Guideline.url_system, Guideline.url_user).where(
        or_(
            Guideline.url.in_(urls),
            Guideline.url_system.in_(urls),
            Guideline.url_user.in_(urls),
        )
    )
    if exclude_id is not None:
        query = query.where(Guideline.id != exclude_id)
    result = await session.execute(query)
    referenced = {value for row in result.all() for value in row if value is not None}
    return urls & referenced


async def _get_guideline_or_404(session: AsyncSession, guideline_id: str) -> Guideline:
    guideline = await session.get(Guideline, guideline_id)
    if guideline is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pauta de evaluación no encontrada.",
        )
    return guideline


async def _permissions(
    session: AsyncSession,
    guideline: Guideline,
    user: User,
    *,
    process_count: int,
    scoped_creator_ids: set[uuid.UUID] | None = None,
) -> tuple[bool, bool]:
    """(can_edit, can_delete) for this viewer, mirroring what the routes enforce.

    `can_delete` folds in `delete_guideline`'s own guard: a pauta attached to
    any process cannot be deleted, whoever asks.
    """
    editable = await can_edit_guideline(
        session, guideline, user, scoped_creator_ids=scoped_creator_ids
    )
    return editable, editable and process_count == 0


async def _assert_can_view(
    session: AsyncSession, guideline: Guideline, user: User
) -> None:
    if not await can_view_guideline(session, guideline, user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permiso para ver esta pauta.",
        )


async def _assert_can_edit(
    session: AsyncSession,
    guideline: Guideline,
    user: User,
    *,
    detail: str = "No tienes permiso para editar esta pauta.",
) -> None:
    if not await can_edit_guideline(session, guideline, user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=detail,
        )


_NAME_TAKEN_DETAIL = "Ya existe una pauta con este nombre."
# GuidelineContent.name is max_length=255; leave room for the " (NN)" suffix so
# an auto-disambiguated name still validates.
_MAX_NAME_LENGTH = 255
_NAME_ATTEMPTS = 50


async def _name_taken(
    session: AsyncSession,
    name: str,
    *,
    creator_id: uuid.UUID | None,
    exclude_id: str | None = None,
) -> bool:
    """Whether `name` is taken *within `creator_id`'s namespace*.

    Uniqueness is per creator (see the partial indexes on `Guideline`), so
    `creator_id` is required rather than optional — passing the wrong one would
    silently check the wrong namespace.
    """
    query = select(Guideline.id).where(Guideline.name == name)
    if creator_id is None:
        query = query.where(Guideline.created_by_id.is_(None))
    else:
        query = query.where(Guideline.created_by_id == creator_id)
    if exclude_id is not None:
        query = query.where(Guideline.id != exclude_id)
    result = await session.execute(query.limit(1))
    return result.scalar_one_or_none() is not None


async def _assert_name_available(
    session: AsyncSession,
    name: str,
    *,
    creator_id: uuid.UUID | None,
    exclude_id: str | None = None,
) -> None:
    if await _name_taken(session, name, creator_id=creator_id, exclude_id=exclude_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=_NAME_TAKEN_DETAIL,
        )


async def _unique_name(
    session: AsyncSession, base_name: str, *, creator_id: uuid.UUID | None
) -> str:
    """Auto-disambiguate a name by appending " (2)", " (3)", ... until free.

    Used where the name is derived rather than deliberately chosen — a generated
    pauta's job title, or a duplicate's "(copia)" default. The final name is
    returned to the client, which surfaces it, so the rename is never silent.
    """
    # Reserve room for the suffix up front so the result always fits in
    # GuidelineContent.name / Guideline.name (both max 255). Derived names are
    # built from another name (`f"{source.name} (copia)"`), so they can already
    # exceed the limit before any suffix: `trimmed` is the first candidate too,
    # not just the base for the numbered ones. Assigning an over-long name to
    # GuidelineContent would not raise (no validate_assignment) and would only
    # fail at INSERT, as a DataError that `_commit_or_name_conflict` does not
    # translate.
    suffix_room = len(f" ({_NAME_ATTEMPTS})")
    trimmed = base_name[: _MAX_NAME_LENGTH - suffix_room].rstrip() or "Pauta"

    candidate = trimmed
    for attempt in range(2, _NAME_ATTEMPTS + 2):
        if not await _name_taken(session, candidate, creator_id=creator_id):
            return candidate
        candidate = f"{trimmed} ({attempt})"

    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="No se pudo generar un nombre único para la pauta.",
    )


# The partial unique indexes on Guideline.name (see `Guideline.__table_args__`
# and migration 0020): one per creator, one for system guidelines.
_NAME_INDEXES = ("uq_guideline_creator_name", "uq_guideline_system_name")


def _is_name_conflict(exc: IntegrityError) -> bool:
    """Whether `exc` is a violation of one of the guideline-name indexes.

    SQLAlchemy's asyncpg adapter only carries the SQLSTATE over to `exc.orig`
    (as `sqlstate`/`pgcode`), not the constraint name, so the index is read from
    the message, where Postgres always names it. Gated on 23505
    (unique_violation) so an unrelated failure that happens to mention an index
    name cannot be misread as a 400.
    """
    orig = exc.orig
    if getattr(orig, "sqlstate", None) != "23505":
        return False
    message = str(orig)
    return any(index in message for index in _NAME_INDEXES)


async def _commit_or_name_conflict(
    session: AsyncSession, *, orphan_urls: frozenset[str] = frozenset()
) -> None:
    """Commit, converting a unique-name violation into the same 400 as the
    up-front check.

    `_assert_name_available` / `_unique_name` are check-then-insert, so a
    concurrent request can still win the race; the partial unique indexes are
    the real enforcement point and this keeps that surfacing as a 400 instead
    of a 500.

    Only those two indexes are translated. Any other IntegrityError (a broken
    `process.guideline_id` FK, say) is re-raised so it surfaces as the 500 it
    is, instead of a 400 blaming a name that is perfectly free.
    """
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        if not _is_name_conflict(exc):
            raise
        for gs_url in orphan_urls:
            logger.warning(
                "Orphan guideline document left at %s after a name conflict",
                gs_url,
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=_NAME_TAKEN_DETAIL,
        ) from None


def _has_system_version(guideline: Guideline) -> bool:
    """True when `url_system` is a frozen, AI-generated draft.

    Not `url != url_system`: a guideline created without generation starts with
    both pointing at its own first save, so the first edit made the editor
    offer an "original del sistema" the system never generated. Only
    `/generate-draft` produces a `draft-…` object, and `create_guideline`
    derives that URL server-side from a pattern-validated id.
    """
    return _DRAFT_OBJECT_RE.search(guideline.url_system) is not None
