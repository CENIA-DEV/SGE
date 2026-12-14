"""Support multiple administrators per work group.

Revision ID: 0008_work_group_managers
Revises: 0007_one_group_per_admin
Create Date: 2026-07-29
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0008_work_group_managers"
down_revision: Union[str, Sequence[str], None] = "0007_one_group_per_admin"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "work_group_manager",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("group_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("assigned_by_id", sa.Uuid(), nullable=True),
        sa.Column(
            "assigned_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["assigned_by_id"], ["user.id"], ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["group_id"], ["work_group.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "group_id", "user_id", name="uq_work_group_manager"
        ),
    )
    op.create_index(
        "ix_work_group_manager_group_id",
        "work_group_manager",
        ["group_id"],
    )
    op.create_index(
        "ix_work_group_manager_user_id",
        "work_group_manager",
        ["user_id"],
    )

    # Backfill from the previous single-manager column.
    op.execute(
        sa.text(
            "INSERT INTO work_group_manager (id, group_id, user_id, assigned_at) "
            "SELECT gen_random_uuid(), id, managed_by_id, CURRENT_TIMESTAMP "
            "FROM work_group WHERE managed_by_id IS NOT NULL"
        )
    )

    op.drop_constraint(
        "fk_work_group_managed_by_id_user",
        "work_group",
        type_="foreignkey",
    )
    op.drop_index("ix_work_group_managed_by_id", table_name="work_group")
    op.drop_column("work_group", "managed_by_id")


def downgrade() -> None:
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
        unique=True,
    )
    op.execute(
        sa.text(
            "UPDATE work_group wg SET managed_by_id = ("
            "SELECT wgm.user_id FROM work_group_manager wgm "
            "WHERE wgm.group_id = wg.id "
            "ORDER BY wgm.assigned_at, wgm.id LIMIT 1"
            ")"
        )
    )
    op.drop_index("ix_work_group_manager_user_id", table_name="work_group_manager")
    op.drop_index(
        "ix_work_group_manager_group_id", table_name="work_group_manager"
    )
    op.drop_table("work_group_manager")
