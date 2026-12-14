"""Add name column to guideline.

Revision ID: 0011_guideline_name
Revises: 0010_guideline_table
Create Date: 2026-08-26
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0011_guideline_name"
down_revision: Union[str, Sequence[str], None] = "0010_guideline_table"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "guideline",
        sa.Column(
            "name",
            sa.String(length=255),
            nullable=False,
            server_default="",
        ),
    )


def downgrade() -> None:
    op.drop_column("guideline", "name")
