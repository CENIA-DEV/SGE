"""Add created_by_id to guideline.

Revision ID: 0012_guideline_created_by
Revises: 0011_guideline_name
Create Date: 2026-08-26
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0012_guideline_created_by"
down_revision: Union[str, Sequence[str], None] = "0011_guideline_name"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "guideline",
        sa.Column("created_by_id", sa.Uuid(), nullable=True),
    )
    op.create_index(
        op.f("ix_guideline_created_by_id"),
        "guideline",
        ["created_by_id"],
        unique=False,
    )
    op.create_foreign_key(
        op.f("fk_guideline_created_by_id_user"),
        "guideline",
        "user",
        ["created_by_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("fk_guideline_created_by_id_user"),
        "guideline",
        type_="foreignkey",
    )
    op.drop_index(op.f("ix_guideline_created_by_id"), table_name="guideline")
    op.drop_column("guideline", "created_by_id")
