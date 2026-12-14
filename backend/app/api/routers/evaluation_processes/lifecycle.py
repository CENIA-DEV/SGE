"""Process lookup, access checks, creation, updates and status rules."""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import EvaluationProcess, Guideline, User, utc_now
from app.schemas.evaluation_process import (
    PROCESS_NAME_MAX_LENGTH,
    EvaluationProcessCreate,
    EvaluationProcessUpdate,
)
from app.services.access import can_view_guideline, resolve_my_access

logger = logging.getLogger("app.evaluation_processes")

VALID_STATUSES = frozenset(
    {"draft", "eval_ready", "in_evaluation", "completed", "archived"}
)

# How many times to re-derive a code when a concurrent insert takes it first.
CODE_ATTEMPTS = 5


def normalize_name(name: str) -> str:
    cleaned = name.strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El nombre del proceso es obligatorio.",
        )
    return cleaned[:PROCESS_NAME_MAX_LENGTH]


def normalize_optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


async def refresh_guideline_evaluation_flag(
    session: AsyncSession, guideline_id: str | None
) -> None:
    """Recompute `used_for_evaluation` from the processes that actually use it.

    Kept as a column, not derived live, to avoid an EXISTS-per-process N+1 in
    `to_read`; it used to be write-once and stayed stuck when the process that
    froze it was deleted. The every process listing calls.

    Callers are responsible for flushing any pending change to the *evaluated*
    process (e.g. its deletion, or the cvs_url that was just set) before
    calling this, so the query below sees it, and for committing afterwards.

    System guidelines (no owner) are never frozen: they are the shared library,
    so the first evaluation anywhere in the system would otherwise lock
    "Pauta general" against every admin that maintains it. They stay editable,
    and who may edit them is decided by `can_edit_guideline` (admins only).
    """
    if guideline_id is None:
        return
    guideline = await session.get(Guideline, guideline_id)
    if guideline is None:
        return
    if guideline.created_by_id is None:
        guideline.used_for_evaluation = False
        return
    result = await session.execute(
        select(EvaluationProcess.id)
        .where(
            EvaluationProcess.guideline_id == guideline_id,
            EvaluationProcess.cvs_url.is_not(None),
        )
        .limit(1)
    )
    guideline.used_for_evaluation = result.scalar_one_or_none() is not None


async def next_process_code(session: AsyncSession) -> str:
    """Next free code for the current year.

    From the highest stored sequence, not a row count: a deletion must not make
    the generator hand out a taken code.
    """
    year = datetime.now(timezone.utc).year
    prefix = f"SEL-{year}-"
    result = await session.execute(
        select(EvaluationProcess.code).where(EvaluationProcess.code.like(f"{prefix}%"))
    )
    highest = 0
    for code in result.scalars():
        suffix = code[len(prefix) :]
        if suffix.isdigit():
            highest = max(highest, int(suffix))
    return f"{prefix}{highest + 1:03d}"


async def get_process_or_404(
    session: AsyncSession, process_id: uuid.UUID, *, for_update: bool = False
) -> EvaluationProcess:
    """Load a process or 404.

    `for_update` takes the row lock `/evaluate` claims under, so a concurrent
    claim is serialised against the caller instead of interleaving with it.
    """
    query = select(EvaluationProcess).where(EvaluationProcess.id == process_id)
    if for_update:
        query = query.with_for_update()
    result = await session.execute(query)
    process = result.scalar_one_or_none()
    if not process:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Proceso de evaluación no encontrado.",
        )
    return process


async def require_owner_access(
    session: AsyncSession, process: EvaluationProcess, user: User
) -> str:
    access = await resolve_my_access(session, process, user)
    if access != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permiso para acceder a este proceso.",
        )
    return access


async def require_manage_access(
    session: AsyncSession, process: EvaluationProcess, user: User
) -> str:
    """Owner or scoped admin: full control (view/edit/delete)."""
    access = await resolve_my_access(session, process, user)
    if access not in {"owner", "admin"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permiso para gestionar este proceso.",
        )
    return access


async def apply_update(
    session: AsyncSession,
    process: EvaluationProcess,
    payload: EvaluationProcessUpdate,
    user: User,
) -> None:
    data = payload.model_dump(exclude_unset=True)

    if "name" in data and data["name"] is not None:
        process.name = normalize_name(data["name"])
    if "required_profile" in data:
        process.required_profile = normalize_optional_text(data["required_profile"])
    if "guideline_id" in data:
        if process.cvs_url:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No se puede cambiar la pauta de un proceso ya evaluado.",
            )
        previous_guideline_id = process.guideline_id
        guideline_id = data["guideline_id"]
        if guideline_id is None or guideline_id == "":
            process.guideline_id = None
        else:
            guideline = await session.get(Guideline, guideline_id)
            if guideline is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Pauta de evaluación no encontrada.",
                )
            # `can_view_guideline` grants view through "a process of mine
            # uses it", so attaching would bootstrap read on someone's rubric.
            if not await can_view_guideline(session, guideline, user):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="No tienes permiso para usar esta pauta.",
                )
            process.guideline_id = guideline.id
        if previous_guideline_id != process.guideline_id:
            await session.flush()
            await refresh_guideline_evaluation_flag(session, previous_guideline_id)
            await refresh_guideline_evaluation_flag(session, process.guideline_id)
    # cvs_url and results are never accepted from a payload: both are gs://
    # URLs the backend dereferences, so a client-writable one would turn the
    # download, delete and results endpoints into bucket-wide primitives.
    if "applicant_count" in data and data["applicant_count"] is not None:
        process.applicant_count = max(0, int(data["applicant_count"]))
    if "is_active" in data and data["is_active"] is not None:
        process.is_active = bool(data["is_active"])
    if "status" in data and data["status"] is not None:
        if data["status"] not in VALID_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Estado de proceso no válido.",
            )
        if process.cvs_url and data["status"] in {"draft", "eval_ready"}:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Un proceso ya evaluado no puede volver a borrador o listo para evaluar.",
            )
        process.status = data["status"]
        # The error belongs to the failed run; moving the process ends it.
        process.evaluation_error = None

    process.updated_at = utc_now()


async def create_process_for_user(
    session: AsyncSession,
    user: User,
    payload: EvaluationProcessCreate,
) -> EvaluationProcess:
    name = normalize_name(payload.name)
    required_profile = normalize_optional_text(payload.required_profile)

    # Retrying covers two requests picking the same code at the same time.
    for _ in range(CODE_ATTEMPTS):
        process = EvaluationProcess(
            code=await next_process_code(session),
            name=name,
            required_profile=required_profile,
            status="draft",
            created_by_id=user.id,
            is_active=True,
        )
        session.add(process)
        try:
            await session.commit()
        except IntegrityError:
            await session.rollback()
            continue
        await session.refresh(process)
        return process

    logger.error("Could not allocate a process code after %s tries", CODE_ATTEMPTS)
    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="No se pudo generar un código para el proceso. Vuelve a intentarlo.",
    )
