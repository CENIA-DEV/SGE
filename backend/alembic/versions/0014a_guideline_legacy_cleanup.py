"""Remove the legacy placeholder guidelines seeded before 0011.

Revision ID: 0014a_guideline_legacy_cleanup
Revises: 0014_process_guideline_urls
Create Date: 2026-09-08

The original seed inserted three rows keyed by a human-readable id
(`pauta-general`, `pauta-tecnica`, `pauta-juridica`) whose `url` was a
placeholder `guideline://<id>` — never a real object. 0011 then added `name`
NOT NULL with `server_default=""` and no backfill, so on any database seeded
before the current seed those rows are still `name = ''`.

That breaks every later uniqueness step: 0015's global `UNIQUE(name)` and, just
as much, 0020's `uq_guideline_system_name` (unique on `name` where
`created_by_id IS NULL`) — the three rows have no owner, so both see three
duplicates of `''` and the whole upgrade fails before `seed` or `backend` can
start.

The rows cannot be repaired into something useful: their `url` points at
nothing, and the current seed looks system guidelines up by name, so it creates
fresh ones rather than reusing these. `evaluation_process.guideline_id` is
ON DELETE SET NULL, so dropping them just detaches the placeholder.

Data-only; no schema change.
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0014a_guideline_legacy_cleanup"
down_revision: Union[str, Sequence[str], None] = "0014_process_guideline_urls"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_LEGACY_IDS = ("pauta-general", "pauta-tecnica", "pauta-juridica")


def upgrade() -> None:
    # `url = 'guideline://' || id` is exactly what the old seed wrote, and it
    # keeps this from touching a real guideline that happened to reuse one of
    # the ids. Spelled as a literal list rather than a bound parameter so the
    # statement also works under `alembic upgrade --sql`.
    id_list = ", ".join(f"'{legacy_id}'" for legacy_id in _LEGACY_IDS)
    op.execute(
        sa.text(
            f"DELETE FROM guideline WHERE id IN ({id_list}) "
            "AND url = 'guideline://' || id"
        )
    )

    # Safety net for any other row left nameless by 0011: without this the
    # partial unique index in 0020 would fail again on a database we have not
    # seen. The id keeps the generated names distinct.
    op.execute(
        sa.text("UPDATE guideline SET name = 'Pauta sin nombre ' || id WHERE name = ''")
    )


def downgrade() -> None:
    # Nothing to restore: the deleted rows were placeholders pointing at no
    # document, and the renamed ones only ever had a name by accident of a
    # missing backfill.
    pass
