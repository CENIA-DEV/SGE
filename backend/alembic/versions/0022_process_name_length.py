"""Widen evaluation process names from 160 to 300 characters.

Revision ID: 0022_process_name_length
Revises: 0021_process_workflow_run
Create Date: 2026-10-06

Public-sector job titles often carry the unit, grade and region, which did not
fit in 160 characters.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Union

import sqlalchemy as sa
from alembic import op

revision: str = "0022_process_name_length"
down_revision: Union[str, None] = "0021_process_workflow_run"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column(
        "evaluation_process",
        "name",
        existing_type=sa.String(length=160),
        type_=sa.String(length=300),
        existing_nullable=False,
    )


def downgrade() -> None:
    # Fails if any name is now longer than 160 characters; shorten those first.
    op.alter_column(
        "evaluation_process",
        "name",
        existing_type=sa.String(length=300),
        type_=sa.String(length=160),
        existing_nullable=False,
    )
