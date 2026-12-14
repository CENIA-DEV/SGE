import uuid
from collections.abc import AsyncGenerator
from datetime import datetime, timezone

from fastapi import Depends
from fastapi_users.db import SQLAlchemyBaseUserTableUUID, SQLAlchemyUserDatabase
from fastapi_users_db_sqlalchemy.access_token import (
    SQLAlchemyAccessTokenDatabase,
    SQLAlchemyBaseAccessTokenTableUUID,
)
from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    text,
)
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app.core.config import get_settings

settings = get_settings()


class Base(DeclarativeBase):
    pass


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(SQLAlchemyBaseUserTableUUID, Base):
    """User table (id, email, hashed_password, is_active/superuser/verified).

    Extended with platform profile data shown across the app.
    """

    name: Mapped[str] = mapped_column(String(length=120), nullable=False)
    role: Mapped[str] = mapped_column(
        String(length=32), default="evaluador", nullable=False
    )

    # Platform profile fields
    rut: Mapped[str | None] = mapped_column(String(length=20), nullable=True)
    position: Mapped[str | None] = mapped_column(String(length=120), nullable=True)
    institution: Mapped[str | None] = mapped_column(String(length=160), nullable=True)
    unit: Mapped[str | None] = mapped_column(String(length=160), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(length=40), nullable=True)

    # Admin permissions (only meaningful for role == "admin")
    can_create_admins: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    can_create_evaluators: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    can_manage_admin_status: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    can_manage_evaluator_status: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    can_edit_evaluator_profiles: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    can_manage_work_groups: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    can_view_all_work_groups: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    can_view_all_processes: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )

    # Account timeline / provenance
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=text("CURRENT_TIMESTAMP"),
        nullable=False,
    )
    # Admin who granted platform access (null for seed/system users).
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("user.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_by_name: Mapped[str | None] = mapped_column(
        String(length=120), nullable=True
    )
    # Invited users must finish profile + password change on first login.
    must_complete_profile: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )


class AccessToken(SQLAlchemyBaseAccessTokenTableUUID, Base):
    """Server-side session tokens (revocable), used by the database strategy."""


class WorkGroup(Base):
    """Named work group that can include multiple evaluators."""

    __tablename__ = "work_group"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    name: Mapped[str] = mapped_column(String(length=160), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("user.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=text("CURRENT_TIMESTAMP"),
        nullable=False,
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False
    )


class WorkGroupMember(Base):
    """Membership of an evaluator in a work group."""

    __tablename__ = "work_group_member"
    __table_args__ = (
        UniqueConstraint("group_id", "user_id", name="uq_work_group_member"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    group_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("work_group.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("user.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    added_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("user.id", ondelete="SET NULL"),
        nullable=True,
    )
    added_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=text("CURRENT_TIMESTAMP"),
        nullable=False,
    )


class WorkGroupManager(Base):
    """Administrators assigned to manage a work group."""

    __tablename__ = "work_group_manager"
    __table_args__ = (
        UniqueConstraint("group_id", "user_id", name="uq_work_group_manager"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    group_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("work_group.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("user.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    assigned_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("user.id", ondelete="SET NULL"),
        nullable=True,
    )
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=text("CURRENT_TIMESTAMP"),
        nullable=False,
    )


class Guideline(Base):
    """Evaluation guideline (pauta) referenced by processes."""

    __tablename__ = "guideline"

    # Names are unique per creator, not globally: `list_guidelines` only shows a
    # user their own guidelines plus the system ones, so a global constraint
    # would reject a name because of a row the user cannot see. Two partial
    # indexes rather than one UNIQUE(created_by_id, name), because Postgres does
    # not enforce a composite UNIQUE when a column is NULL — which is exactly
    # the case for system guidelines.
    __table_args__ = (
        Index(
            "uq_guideline_creator_name",
            "created_by_id",
            "name",
            unique=True,
            postgresql_where=text("created_by_id IS NOT NULL"),
        ),
        Index(
            "uq_guideline_system_name",
            "name",
            unique=True,
            postgresql_where=text("created_by_id IS NULL"),
        ),
    )

    id: Mapped[str] = mapped_column(String(length=64), primary_key=True)
    url: Mapped[str] = mapped_column(String(length=1024), nullable=False)
    # The original, frozen document generated at creation/regeneration time —
    # never overwritten by a manual edit. `url_user` is the live edited copy;
    # it is None only when `url == url_system` (no divergence yet), which
    # happens for guidelines created without an AI-generated draft, or before
    # any edit is made to one whose system version is such a draft. `url`
    # always mirrors whichever of the two is currently live.
    url_system: Mapped[str] = mapped_column(String(length=1024), nullable=False)
    url_user: Mapped[str | None] = mapped_column(String(length=1024), nullable=True)
    # Uniqueness is enforced by the partial indexes in __table_args__.
    name: Mapped[str] = mapped_column(
        String(length=255), nullable=False, default="", server_default=""
    )
    score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    # Once a process is evaluated with this guideline attached, it is frozen:
    # editing it further would silently change the rubric behind an already
    # completed evaluation, so update_guideline() rejects it once this is set.
    # Only for owned guidelines: a system one is shared by everybody, so the
    # first evaluation anywhere would freeze it for every admin. It stays False
    # there — see refresh_guideline_evaluation_flag.
    used_for_evaluation: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("user.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=text("CURRENT_TIMESTAMP"),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=text("CURRENT_TIMESTAMP"),
        onupdate=utc_now,
        nullable=False,
    )


class EvaluationProcess(Base):
    """Evaluation process for a job opening (CVs + guideline attached later)."""

    __tablename__ = "evaluation_process"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    # Human-readable code, e.g. SEL-2026-001
    code: Mapped[str] = mapped_column(String(length=32), nullable=False, unique=True)
    # Process / position name
    name: Mapped[str] = mapped_column(String(length=300), nullable=False)
    required_profile: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Guideline (pauta) FK — set from process library
    guideline_id: Mapped[str | None] = mapped_column(
        String(length=64),
        ForeignKey("guideline.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    # Applicants / CVs spreadsheet or archive link; set from process library
    cvs_url: Mapped[str | None] = mapped_column(String(length=1024), nullable=True)
    applicant_count: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    # draft | eval_ready | in_evaluation | completed | archived
    status: Mapped[str] = mapped_column(
        String(length=32),
        default="draft",
        server_default="draft",
        nullable=False,
    )
    # Results payload (JSON) or download link once evaluation finishes
    results: Mapped[str | None] = mapped_column(Text, nullable=True)
    # —— Curricular evaluation pipeline (Google Cloud Workflows) ——
    # Resource name of the execution that is running / last ran, kept so a
    # stuck process can be traced back to its run in the console.
    workflow_execution: Mapped[str | None] = mapped_column(
        String(length=512), nullable=True
    )
    evaluation_started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Set by the pipeline callback when the run fails; cleared on every retry.
    # The process falls back to `eval_ready` so the run can be started again.
    evaluation_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("user.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=text("CURRENT_TIMESTAMP"),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        server_default=text("CURRENT_TIMESTAMP"),
        onupdate=utc_now,
        nullable=False,
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False
    )


engine = create_async_engine(settings.database_url)
async_session_maker = async_sessionmaker(engine, expire_on_commit=False)


def run_migrations() -> None:
    """Apply pending Alembic migrations up to head (sync; safe at startup)."""
    from pathlib import Path

    from alembic import command
    from alembic.config import Config

    ini_path = Path(__file__).resolve().parent.parent / "alembic.ini"
    cfg = Config(str(ini_path))
    command.upgrade(cfg, "head")


async def create_db_and_tables() -> None:
    """Compatibility wrapper used by lifespan/seed — now runs Alembic."""
    run_migrations()


async def get_async_session() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_maker() as session:
        yield session


async def get_user_db(session: AsyncSession = Depends(get_async_session)):
    yield SQLAlchemyUserDatabase(session, User)


async def get_access_token_db(session: AsyncSession = Depends(get_async_session)):
    yield SQLAlchemyAccessTokenDatabase(session, AccessToken)
