"""Add guideline.updated_at.

Revision ID: 0016_guideline_updated_at
Revises: 0015_guideline_used_eval
Create Date: 2026-08-28
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0016_guideline_updated_at"
down_revision: Union[str, Sequence[str], None] = "0015_guideline_used_eval"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "guideline",
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
    )


def downgrade() -> None:
    op.drop_column("guideline", "updated_at")
