"""Guideline (pauta de evaluación) payloads.

The evaluation structure itself (factor -> subfactor -> criterio) is stored as
a JSON document in GCS; only `id`/`url`/`name`/`score` are persisted in SQL.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field, model_validator

# Field names are snake_case throughout, matching this codebase's convention
# (see EvaluationProcessRead) — the frontend mirrors these names verbatim.


class GuidelineCriterionSchema(BaseModel):
    """One graded tier ("tramo") of a subfactor.

    An applicant falls into a single tier, so the tiers of a subfactor are
    alternatives, not components that add up.
    """

    id: str
    criterio: str = Field(min_length=1, max_length=500)
    puntaje: float = Field(ge=0)


class GuidelineSubfactorSchema(BaseModel):
    id: str
    subfactor: str = Field(min_length=1, max_length=500)
    criteria: list[GuidelineCriterionSchema] = Field(default_factory=list)

    @property
    def puntaje_maximo(self) -> float:
        """The best tier available here: what a perfect applicant scores."""
        return max((criterion.puntaje for criterion in self.criteria), default=0.0)


class GuidelineFactorSchema(BaseModel):
    id: str
    factor: str = Field(min_length=1, max_length=500)
    # Derived from the subfactors, never taken from the client: see
    # `_derive_puntaje_maximo`. It stays a stored field so the document in GCS
    # and the API response carry the total without every reader recomputing it.
    puntaje_maximo: float = Field(default=0.0, ge=0)
    puntaje_minimo_aprobacion: float = Field(ge=0)
    subfactors: list[GuidelineSubfactorSchema] = Field(default_factory=list)

    @model_validator(mode="after")
    def _derive_puntaje_maximo(self) -> "GuidelineFactorSchema":
        """Recompute the maximum from the tiers, ignoring what came in.

        Recomputing (rather than validating the incoming value) also repairs
        documents written under the previous rule, which required the tiers to
        add up to the maximum: they load with a corrected total instead of
        failing to load at all.
        """
        self.puntaje_maximo = sum(
            subfactor.puntaje_maximo for subfactor in self.subfactors
        )
        return self


class GuidelineContent(BaseModel):
    """The JSON document uploaded to GCS for a guideline."""

    name: str = Field(min_length=1, max_length=255)
    factors: list[GuidelineFactorSchema] = Field(default_factory=list)

    @property
    def puntaje_maximo(self) -> float:
        """What a perfect applicant scores: the sum of the factors' maxima.

        This is what `Guideline.score` stores in SQL; it is not required to
        add up to any particular number.
        """
        return sum(factor.puntaje_maximo for factor in self.factors)


class GuidelineSummary(BaseModel):
    """A guideline as embedded in an evaluation process.

    Leaves out what only the guideline routes can resolve (the viewer's
    permissions, the number of processes using it): defaulted here, they read
    as a trustworthy `false`/`0` to any client that consumes them.
    """

    id: str
    url: str
    name: str
    score: float
    used_for_evaluation: bool = False
    created_by_id: uuid.UUID | None = None
    created_by_name: str | None = None
    created_at: datetime
    updated_at: datetime


class GuidelineRead(GuidelineSummary):
    evaluation_process_count: int = 0
    # Resolved per viewer with the same helpers the routers enforce with
    # (app/services/access.py), so the UI stops offering buttons that 403.
    can_edit: bool = False
    can_delete: bool = False


class GuidelineDetailRead(GuidelineRead):
    factors: list[GuidelineFactorSchema] = Field(default_factory=list)
    # True when this guideline originated from an AI-generated draft, which is
    # kept frozen and is therefore available to view/revert to at
    # GET .../system-version. False for one created from scratch.
    has_system_version: bool = False


_DRAFT_ID_CORE = r"draft-[0-9a-f]{32}"
DRAFT_ID_PATTERN = rf"^{_DRAFT_ID_CORE}$"
# The tail of the GCS object a draft id resolves to. Kept next to the id
# pattern so the two cannot drift: `_has_system_version` uses it to tell a
# generated `url_system` from an ordinary first save.
DRAFT_OBJECT_PATTERN = rf"/{_DRAFT_ID_CORE}\.json$"


class GuidelineDraftResponse(GuidelineContent):
    """Response for POST /generate-draft: the zero-score generated content,
    already uploaded to GCS under an opaque `draft_id` so it can be echoed back
    as GuidelineCreate.system_draft_id on first save."""

    draft_id: str


class _GuidelineWriteContent(GuidelineContent):
    """Content arriving from a client.

    The check below lives here and not on `GuidelineFactorSchema`, which also
    parses documents already in GCS: a pauta stored under the previous rule
    (tiers adding up to the maximum) can hold an approval cut above its
    derived maximum, and rejecting that on read would turn an old pauta into a
    502 from `_download_content` instead of letting it be opened and fixed.
    """

    @model_validator(mode="after")
    def _check_minimum_within_maximum(self) -> "_GuidelineWriteContent":
        for factor in self.factors:
            if factor.puntaje_minimo_aprobacion > factor.puntaje_maximo:
                raise ValueError(
                    f'El puntaje mínimo de aprobación del factor "{factor.factor}" '
                    f"({factor.puntaje_minimo_aprobacion:g}) no puede superar su "
                    f"puntaje máximo ({factor.puntaje_maximo:g})."
                )
        return self


class GuidelineCreate(_GuidelineWriteContent):
    # When set, the new guideline is attached to that process in the same
    # request. See create_guideline().
    for_process_id: uuid.UUID | None = None
    # Opaque id of the untouched, zero-score draft this guideline originated
    # from, as returned by /generate-draft. The server derives the gs:// URL
    # from it (`guideline_gs_url`) and stores that as url_system, instead of
    # re-uploading this payload's already-scored content as the "system"
    # version. Absent for guidelines created without going through
    # generate-draft.
    #
    # Deliberately an id and not a URL: a client-supplied gs:// URL was stored
    # verbatim into url_system, and delete_guideline deletes url_system — which
    # made it an arbitrary-object-delete primitive over the whole bucket. The
    # pattern also prevents aiming url_system at another guideline's live
    # document, since `<uuid4hex>` and `<id>_user` never match `draft-…`.
    system_draft_id: str | None = Field(default=None, pattern=DRAFT_ID_PATTERN)


class GuidelineUpdate(_GuidelineWriteContent):
    pass


class GuidelineDuplicate(BaseModel):
    # Same semantics as GuidelineCreate.for_process_id: when set, the copy is
    # attached to that process in the same request. The copy is always a new
    # row with its own uuid — never written into the process's current
    # guideline_id slot, which used to overwrite the very pauta being copied.
    for_process_id: uuid.UUID | None = None
    # Derived from a process or source name rather than typed, so
    # duplicate_guideline auto-disambiguates it instead of rejecting it; it may
    # come back from the API shortened and/or suffixed with " (2)".
    name: str | None = Field(default=None, min_length=1, max_length=255)
