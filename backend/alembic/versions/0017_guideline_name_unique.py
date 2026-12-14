"""Add UNIQUE constraint on guideline (created_by_id, name).

Revision ID: 0017_guideline_name_unique
Revises: 0016_guideline_updated_at
Create Date: 2026-09-01
"""

from __future__ import annotations

from typing import Sequence, Union

from alembic import op

revision: str = "0017_guideline_name_unique"
down_revision: Union[str, Sequence[str], None] = "0016_guideline_updated_at"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        DO $$
        BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM pg_constraint WHERE conname = 'uq_guideline_created_by_name'
            ) THEN
                ALTER TABLE guideline ADD CONSTRAINT uq_guideline_created_by_name UNIQUE (created_by_id, name);
            END IF;
        END $$;
        """
    )


def downgrade() -> None:
    op.drop_constraint("uq_guideline_created_by_name", "guideline", type_="unique")
