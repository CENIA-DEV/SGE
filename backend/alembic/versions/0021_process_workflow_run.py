"""Track the curricular evaluation pipeline run on the process.

Revision ID: 0021_process_workflow_run
Revises: 0020_guideline_name_partial
Create Date: 2026-09-13

Evaluating used to be synchronous: the upload finished and the process was
already `completed`. It now hands the work to a Google Cloud Workflows
execution and answers immediately, so the row has to remember which run is in
flight (`workflow_execution`, `evaluation_started_at`) and why the last one
failed (`evaluation_error`), which is what the callback writes back and what
the UI reads instead of polling.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Union

import sqlalchemy as sa
from alembic import op

revision: str = "0021_process_workflow_run"
down_revision: Union[str, None] = "0020_guideline_name_partial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "evaluation_process",
        sa.Column("workflow_execution", sa.String(length=512), nullable=True),
    )
    op.add_column(
        "evaluation_process",
        sa.Column(
            "evaluation_started_at", sa.DateTime(timezone=True), nullable=True
        ),
    )
    op.add_column(
        "evaluation_process",
        sa.Column("evaluation_error", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("evaluation_process", "evaluation_error")
    op.drop_column("evaluation_process", "evaluation_started_at")
    op.drop_column("evaluation_process", "workflow_execution")
