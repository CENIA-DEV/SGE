"""Replace the guideline name UNIQUE constraints with the model's partial indexes.

Revision ID: 0020_guideline_name_partial
Revises: 0019_guideline_eval_backfill
Create Date: 2026-09-07

`Guideline.__table_args__` declares uniqueness as two partial indexes — per
creator for owned guidelines, global for system ones (created_by_id IS NULL,
where a composite UNIQUE would not be enforced by Postgres at all). No
migration ever created them: 0015 added a global UNIQUE(name) and 0017 a
redundant UNIQUE(created_by_id, name).

The global constraint rejected a name because of a row the user cannot see —
`list_guidelines` only shows a user their own guidelines plus the system ones —
and it made `_commit_or_name_conflict` unreachable, since the router checks
availability per creator and so never produced the violation it handles.

`uq_guideline_system_name` is unique on `name` alone for owner-less rows, so it
is *not* implied by either constraint it replaces — the rows that would violate
it are the nameless legacy guidelines, which 0014a deletes or renames before
this revision runs. Nothing else needs cleaning: for owned rows the global
UNIQUE was strictly stronger than the per-creator index replacing it.
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0020_guideline_name_partial"
down_revision: Union[str, Sequence[str], None] = "0019_guideline_eval_backfill"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # IF EXISTS: 0017 guarded its own creation, so the constraint is not
    # guaranteed to be present on every database that reaches this revision.
    op.execute(
        sa.text("ALTER TABLE guideline DROP CONSTRAINT IF EXISTS uq_guideline_name")
    )
    op.execute(
        sa.text(
            "ALTER TABLE guideline "
            "DROP CONSTRAINT IF EXISTS uq_guideline_created_by_name"
        )
    )
    op.create_index(
        "uq_guideline_creator_name",
        "guideline",
        ["created_by_id", "name"],
        unique=True,
        postgresql_where=sa.text("created_by_id IS NOT NULL"),
    )
    op.create_index(
        "uq_guideline_system_name",
        "guideline",
        ["name"],
        unique=True,
        postgresql_where=sa.text("created_by_id IS NULL"),
    )


def downgrade() -> None:
    # The global UNIQUE(name) from 0015 is deliberately not restored: rows that
    # are valid under the per-creator indexes can share a name, so recreating
    # it would fail on any database that used them.
    op.drop_index("uq_guideline_system_name", table_name="guideline")
    op.drop_index("uq_guideline_creator_name", table_name="guideline")
    op.create_unique_constraint(
        "uq_guideline_created_by_name", "guideline", ["created_by_id", "name"]
    )
