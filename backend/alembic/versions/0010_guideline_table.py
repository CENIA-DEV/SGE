"""Add guideline table; replace evaluation_process.guideline_url with guideline_id.

Revision ID: 0010_guideline_table
Revises: 0009_drop_process_job_desc
Create Date: 2026-08-05
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0010_guideline_table"
down_revision: Union[str, Sequence[str], None] = "0009_drop_process_job_desc"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "guideline",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("url", sa.String(length=1024), nullable=False),
        sa.Column("score", sa.Float(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.add_column(
        "evaluation_process",
        sa.Column("guideline_id", sa.String(length=64), nullable=True),
    )
    op.create_index(
        op.f("ix_evaluation_process_guideline_id"),
        "evaluation_process",
        ["guideline_id"],
        unique=False,
    )
    op.create_foreign_key(
        op.f("fk_evaluation_process_guideline_id_guideline"),
        "evaluation_process",
        "guideline",
        ["guideline_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.drop_column("evaluation_process", "guideline_url")


def downgrade() -> None:
    op.add_column(
        "evaluation_process",
        sa.Column("guideline_url", sa.String(length=1024), nullable=True),
    )
    op.drop_constraint(
        op.f("fk_evaluation_process_guideline_id_guideline"),
        "evaluation_process",
        type_="foreignkey",
    )
    op.drop_index(
        op.f("ix_evaluation_process_guideline_id"),
        table_name="evaluation_process",
    )
    op.drop_column("evaluation_process", "guideline_id")
    op.drop_table("guideline")
