"""Add can_view_all_processes; drop evaluation_process_share.

Revision ID: 0005_process_ownership_scope
Revises: 0004_applicant_count
Create Date: 2026-07-29

Process sharing ACLs are discarded. Processes remain owned by their
creators; admin access is scoped via can_view_all_processes or groups
created by the admin.
"""

from __future__ import annotations

import logging
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

logger = logging.getLogger("alembic.runtime.migration")

revision: str = "0005_process_ownership_scope"
down_revision: Union[str, Sequence[str], None] = "0004_applicant_count"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "user",
        sa.Column(
            "can_view_all_processes",
            sa.Boolean(),
            server_default="false",
            nullable=False,
        ),
    )
    # Existing platform administrators must not lose the new global scope.
    # Also normalize legacy "all permissions" admins as real superadmins.
    op.execute(
        sa.text(
            'UPDATE "user" SET can_view_all_processes = true '
            "WHERE is_superuser = true OR ("
            "can_create_admins = true AND "
            "can_create_evaluators = true AND "
            "can_manage_admin_status = true AND "
            "can_manage_evaluator_status = true AND "
            "can_edit_evaluator_profiles = true AND "
            "can_manage_work_groups = true AND "
            "can_view_all_work_groups = true)"
        )
    )
    op.execute(
        sa.text(
            'UPDATE "user" SET is_superuser = true '
            "WHERE can_create_admins = true AND "
            "can_create_evaluators = true AND "
            "can_manage_admin_status = true AND "
            "can_manage_evaluator_status = true AND "
            "can_edit_evaluator_profiles = true AND "
            "can_manage_work_groups = true AND "
            "can_view_all_work_groups = true AND "
            "can_view_all_processes = true"
        )
    )

    bind = op.get_bind()
    share_count = bind.execute(
        sa.text("SELECT COUNT(*) FROM evaluation_process_share")
    ).scalar()
    logger.info(
        "Discarding %s evaluation_process_share row(s); "
        "process ownership is unchanged.",
        share_count,
    )

    op.drop_index(
        "ix_evaluation_process_share_group_id",
        table_name="evaluation_process_share",
    )
    op.drop_index(
        "ix_evaluation_process_share_process_id",
        table_name="evaluation_process_share",
    )
    op.drop_table("evaluation_process_share")


def downgrade() -> None:
    op.create_table(
        "evaluation_process_share",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("process_id", sa.Uuid(), nullable=False),
        sa.Column("group_id", sa.Uuid(), nullable=False),
        sa.Column(
            "access",
            sa.String(length=16),
            server_default="view",
            nullable=False,
        ),
        sa.Column("shared_by_id", sa.Uuid(), nullable=True),
        sa.Column(
            "shared_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["group_id"], ["work_group.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["process_id"], ["evaluation_process.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["shared_by_id"], ["user.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "process_id", "group_id", name="uq_evaluation_process_share"
        ),
    )
    op.create_index(
        "ix_evaluation_process_share_process_id",
        "evaluation_process_share",
        ["process_id"],
    )
    op.create_index(
        "ix_evaluation_process_share_group_id",
        "evaluation_process_share",
        ["group_id"],
    )
    op.drop_column("user", "can_view_all_processes")
