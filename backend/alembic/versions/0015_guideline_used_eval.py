"""Add guideline.used_for_evaluation.

Revision ID: 0015_guideline_used_eval
Revises: 0014a_guideline_legacy_cleanup
Create Date: 2026-08-28

This revision also used to create a global `UNIQUE(name)` on guideline. It no
longer does: 0020 drops that constraint again in favour of the model's two
partial indexes, so creating it here was pure churn — and it failed outright on
any database still carrying the nameless legacy rows that 0014a now removes. A
database that applied the earlier version of this revision still converges,
because 0020 drops the constraint with IF EXISTS.
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0015_guideline_used_eval"
down_revision: Union[str, Sequence[str], None] = "0014a_guideline_legacy_cleanup"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "guideline",
        sa.Column(
            "used_for_evaluation",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )


def downgrade() -> None:
    op.drop_column("guideline", "used_for_evaluation")
