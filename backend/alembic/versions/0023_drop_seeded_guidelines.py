"""Remove the sample system guidelines the seed used to create.

Revision ID: 0023_drop_seeded_guidelines
Revises: 0022_process_name_length
Create Date: 2026-10-06

The seed no longer creates "Pauta general sector público", "Pauta técnica /
datos" and "Pauta jurídica administrativa", but databases it already ran on
still have them. Owner-less pautas are shared by every admin and never frozen
by an evaluation, so editing one changed the rubric under processes already
evaluated with it (#35).

Only rows no process references are deleted: `evaluation_process.guideline_id`
is ON DELETE SET NULL, so dropping one in use would silently detach it from
that process, evaluated or not. Those are left in place and logged.

Matched by the object the seed uploaded them to (`.../<seed key>.json` as
`url_system`), so a pauta left owner-less by a deleted user is never touched.
Their GCS documents are not removed: migrations do not reach the bucket.

Data-only; no schema change.
"""

from __future__ import annotations

import logging
from collections.abc import Sequence
from typing import Union

import sqlalchemy as sa
from alembic import context, op

revision: str = "0023_drop_seeded_guidelines"
down_revision: Union[str, None] = "0022_process_name_length"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

logger = logging.getLogger("alembic.runtime.migration")

_SEED_KEYS = ("pauta-general", "pauta-tecnica", "pauta-juridica")

# Spelled as literals rather than bound parameters so the statements also work
# under `alembic upgrade --sql`.
_SEEDED = (
    "guideline.created_by_id IS NULL AND ("
    + " OR ".join(f"guideline.url_system LIKE '%/{key}.json'" for key in _SEED_KEYS)
    + ")"
)
_IN_USE = (
    "EXISTS (SELECT 1 FROM evaluation_process"
    " WHERE evaluation_process.guideline_id = guideline.id)"
)


def upgrade() -> None:
    if not context.is_offline_mode():
        kept = op.get_bind().execute(
            sa.text(f"SELECT id, name FROM guideline WHERE {_SEEDED} AND {_IN_USE}")
        )
        for guideline_id, name in kept:
            logger.warning(
                "Keeping seeded guideline %s (%s): a process still uses it",
                guideline_id,
                name,
            )

    op.execute(sa.text(f"DELETE FROM guideline WHERE {_SEEDED} AND NOT {_IN_USE}"))


def downgrade() -> None:
    # Nothing to restore: they were sample content, and the seed that created
    # them is gone.
    pass
