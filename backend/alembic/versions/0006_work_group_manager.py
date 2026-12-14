"""Assign an administrator to each work group.

Revision ID: 0006_work_group_manager
Revises: 0005_process_ownership_scope
Create Date: 2026-07-29
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0006_work_group_manager"
down_revision: Union[str, Sequence[str], None] = "0005_process_ownership_scope"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Covers databases where revision 0005 was already applied before its
    # compatibility backfill was introduced.
    op.execute(
        sa.text(
            'UPDATE "user" SET can_view_all_processes = true '
            "WHERE is_superuser = true"
        )
    )
    op.add_column(
        "work_group",
        sa.Column("managed_by_id", sa.Uuid(), nullable=True),
    )
    op.create_foreign_key(
        "fk_work_group_managed_by_id_user",
        "work_group",
        "user",
        ["managed_by_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_work_group_managed_by_id",
        "work_group",
        ["managed_by_id"],
    )
    # Preserve the previous scope: a group initially belongs to the admin
    # who created it. Superadmins may reassign it later.
    op.execute(
        sa.text(
            "UPDATE work_group "
            "SET managed_by_id = created_by_id "
            "WHERE managed_by_id IS NULL"
        )
    )


def downgrade() -> None:
    op.drop_index("ix_work_group_managed_by_id", table_name="work_group")
    op.drop_constraint(
        "fk_work_group_managed_by_id_user",
        "work_group",
        type_="foreignkey",
    )
    op.drop_column("work_group", "managed_by_id")
