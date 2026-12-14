"""Add per-process guideline_url_system/guideline_url_user to evaluation_process.

Revision ID: 0014_process_guideline_urls
Revises: 0013_guideline_created_at
Create Date: 2026-08-28
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0014_process_guideline_urls"
down_revision: Union[str, Sequence[str], None] = "0013_guideline_created_at"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "evaluation_process",
        sa.Column("guideline_url_system", sa.String(length=1024), nullable=True),
    )
    op.add_column(
        "evaluation_process",
        sa.Column("guideline_url_user", sa.String(length=1024), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("evaluation_process", "guideline_url_user")
    op.drop_column("evaluation_process", "guideline_url_system")
