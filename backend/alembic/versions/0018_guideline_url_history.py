"""Move guideline url history from evaluation_process to guideline.

Revision ID: 0018_guideline_url_history
Revises: 0017_guideline_name_unique
Create Date: 2026-09-01
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0018_guideline_url_history"
down_revision: Union[str, Sequence[str], None] = "0017_guideline_name_unique"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "guideline", sa.Column("url_system", sa.String(length=1024), nullable=True)
    )
    op.add_column(
        "guideline", sa.Column("url_user", sa.String(length=1024), nullable=True)
    )

    op.execute(
        """
        UPDATE guideline g SET url_system = COALESCE(
            (SELECT ep.guideline_url_system FROM evaluation_process ep
             WHERE ep.guideline_id = g.id AND ep.guideline_url_system IS NOT NULL
             LIMIT 1),
            g.url
        )
        """
    )
    op.execute(
        """
        UPDATE guideline g SET url_user = g.url
        WHERE g.url IS DISTINCT FROM g.url_system
        """
    )

    op.alter_column("guideline", "url_system", nullable=False)

    op.drop_column("evaluation_process", "guideline_url_system")
    op.drop_column("evaluation_process", "guideline_url_user")


def downgrade() -> None:
    op.add_column(
        "evaluation_process",
        sa.Column("guideline_url_system", sa.String(length=1024), nullable=True),
    )
    op.add_column(
        "evaluation_process",
        sa.Column("guideline_url_user", sa.String(length=1024), nullable=True),
    )
    op.drop_column("guideline", "url_user")
    op.drop_column("guideline", "url_system")
