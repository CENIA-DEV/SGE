"""Add evaluation_process_share table.

Revision ID: 0003_evaluation_process_share
Revises: 0002_evaluation_process
Create Date: 2026-07-28
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0003_evaluation_process_share"
down_revision: Union[str, Sequence[str], None] = "0002_evaluation_process"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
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
            ["group_id"],
            ["work_group.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["process_id"],
            ["evaluation_process.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["shared_by_id"],
            ["user.id"],
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "process_id", "group_id", name="uq_evaluation_process_share"
        ),
    )
    op.create_index(
        op.f("ix_evaluation_process_share_process_id"),
        "evaluation_process_share",
        ["process_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_evaluation_process_share_group_id"),
        "evaluation_process_share",
        ["group_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_evaluation_process_share_group_id"),
        table_name="evaluation_process_share",
    )
    op.drop_index(
        op.f("ix_evaluation_process_share_process_id"),
        table_name="evaluation_process_share",
    )
    op.drop_table("evaluation_process_share")
