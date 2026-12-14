"""Drop the redundant evaluation process job description.

Revision ID: 0009_drop_process_job_desc
Revises: 0008_work_group_managers
Create Date: 2026-07-29
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0009_drop_process_job_desc"
down_revision: Union[str, Sequence[str], None] = "0008_work_group_managers"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_column("evaluation_process", "job_description")


def downgrade() -> None:
    op.add_column(
        "evaluation_process",
        sa.Column("job_description", sa.Text(), nullable=True),
    )
