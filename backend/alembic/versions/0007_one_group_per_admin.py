"""Limit each group administrator to one work group.

Revision ID: 0007_one_group_per_admin
Revises: 0006_work_group_manager
Create Date: 2026-07-29
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0007_one_group_per_admin"
down_revision: Union[str, Sequence[str], None] = "0006_work_group_manager"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Superadmins are platform-wide and must not occupy a group-manager slot.
    op.execute(
        sa.text(
            "UPDATE work_group SET managed_by_id = NULL "
            'WHERE managed_by_id IN (SELECT id FROM "user" '
            "WHERE is_superuser = true)"
        )
    )
    # Keep the oldest assignment if legacy data assigned one admin repeatedly.
    op.execute(
        sa.text(
            "WITH ranked AS ("
            "SELECT id, ROW_NUMBER() OVER ("
            "PARTITION BY managed_by_id ORDER BY created_at, id"
            ") AS position "
            "FROM work_group WHERE managed_by_id IS NOT NULL"
            ") "
            "UPDATE work_group SET managed_by_id = NULL "
            "WHERE id IN (SELECT id FROM ranked WHERE position > 1)"
        )
    )
    op.drop_index("ix_work_group_managed_by_id", table_name="work_group")
    op.create_index(
        "ix_work_group_managed_by_id",
        "work_group",
        ["managed_by_id"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("ix_work_group_managed_by_id", table_name="work_group")
    op.create_index(
        "ix_work_group_managed_by_id",
        "work_group",
        ["managed_by_id"],
        unique=False,
    )
