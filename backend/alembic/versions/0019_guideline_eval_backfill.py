"""Backfill guideline.used_for_evaluation from evaluation_process.cvs_url.

Revision ID: 0019_guideline_eval_backfill
Revises: 0018_guideline_url_history
Create Date: 2026-09-04

`used_for_evaluation` used to be write-once: only evaluate_process_with_file
ever set it to True, and nothing cleared it when the process it froze the
guideline for was deleted, or set it when cvs_url was changed some other way.
This repairs both directions from the current, authoritative state of
evaluation_process.cvs_url — a guideline is "used for evaluation" exactly when
some attached process has cvs_url set.

Data-only; no schema change.
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0019_guideline_eval_backfill"
down_revision: Union[str, Sequence[str], None] = "0018_guideline_url_history"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # `g.created_by_id IS NOT NULL`: system guidelines are the shared library
    # and are never frozen — see refresh_guideline_evaluation_flag, which this
    # must agree with or the next mutation would flip the row back.
    op.execute(
        sa.text(
            "UPDATE guideline g SET used_for_evaluation = ("
            "g.created_by_id IS NOT NULL AND EXISTS ("
            "SELECT 1 FROM evaluation_process ep "
            "WHERE ep.guideline_id = g.id AND ep.cvs_url IS NOT NULL"
            "))"
        )
    )


def downgrade() -> None:
    # The prior values were themselves the bug (some stale, some missed) — not
    # meaningful to restore.
    pass
