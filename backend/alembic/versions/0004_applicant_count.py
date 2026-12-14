"""Add applicant_count to evaluation_process.

Revision ID: 0004_applicant_count
Revises: 0003_evaluation_process_share
Create Date: 2026-07-28
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0004_applicant_count"
down_revision: Union[str, Sequence[str], None] = "0003_evaluation_process_share"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "evaluation_process",
        sa.Column(
            "applicant_count",
            sa.Integer(),
            server_default="0",
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_column("evaluation_process", "applicant_count")
