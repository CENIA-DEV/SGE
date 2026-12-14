"""Evaluation process (proceso de evaluación) payloads."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import AliasChoices, BaseModel, Field, model_validator

from app.schemas.common import ManagedWorkGroupBrief
from app.schemas.guideline import GuidelineSummary

EvaluationProcessStatus = Literal[
    "draft",
    "eval_ready",
    "in_evaluation",
    "completed",
    "archived",
]

# Mirrored in frontend/lib/limits.ts, which shows them as live counters.
PROCESS_NAME_MAX_LENGTH = 300
# Guideline generation (schemas/guideline_generation.py) sizes its job
# description cap from this and the name cap, so a saved process can always be
# drafted.
PROCESS_REQUIRED_PROFILE_MAX_LENGTH = 20_000


class EvaluationProcessCreate(BaseModel):
    """Create with core job data; CVs and guideline are attached later."""

    name: str = Field(min_length=1, max_length=PROCESS_NAME_MAX_LENGTH)
    required_profile: str | None = Field(
        default=None, max_length=PROCESS_REQUIRED_PROFILE_MAX_LENGTH
    )


class EvaluationProcessUpdate(BaseModel):
    # cvs_url and results are intentionally absent: only the backend may set
    # them, from GCS locations it derives itself. A client-writable `results`
    # let a user read another process's ranking through GET /{id}/results.
    name: str | None = Field(
        default=None, min_length=1, max_length=PROCESS_NAME_MAX_LENGTH
    )
    required_profile: str | None = Field(
        default=None, max_length=PROCESS_REQUIRED_PROFILE_MAX_LENGTH
    )
    guideline_id: str | None = Field(default=None, max_length=64)
    applicant_count: int | None = Field(default=None, ge=0)
    status: EvaluationProcessStatus | None = None
    is_active: bool | None = None


class EvaluationProcessRead(BaseModel):
    id: uuid.UUID
    code: str
    name: str
    required_profile: str | None = None
    guideline_id: str | None = None
    guideline: GuidelineSummary | None = None
    cvs_url: str | None = None
    applicant_count: int = 0
    status: EvaluationProcessStatus
    results: str | None = None
    # Pipeline run state. `evaluation_error` is what the UI shows instead of a
    # spinner that never ends when a run dies.
    evaluation_started_at: datetime | None = None
    evaluation_error: str | None = None
    created_at: datetime
    updated_at: datetime
    created_by_id: uuid.UUID | None = None
    created_by_name: str | None = None
    is_active: bool
    # owner = creator; admin = platform admin within scope
    my_access: Literal["owner", "admin"] | None = None
    work_groups: list[ManagedWorkGroupBrief] = Field(default_factory=list)


class EvaluationCompletionNotice(BaseModel):
    """What the pipeline's notify function posts when a run ends.

    Authenticated by the shared-secret header, not by a user session — the
    caller is a Cloud Function. The notice carries no process id, so the
    process is identified by the GCS folder the run worked in.
    """

    process_path: str
    reviewer_email: str | None = None
    # The workflow notifies in both outcomes: "completed" from its last step,
    # and "failed" with `error` from the handler wrapping every stage.
    status: Literal["completed", "failed"] = "completed"
    error: str | None = None


class EvaluationSystemScore(BaseModel):
    """One scorer's verdict on a candidate, as written by the pipeline."""

    rank: int
    score: float


class EvaluationResultEntry(BaseModel):
    """A candidate's place in the fused ranking.

    `fusion_score` is the reciprocal-rank-fusion value (sum of 1/(60+rank)
    across the three scorers), not a 0-1 similarity — it is only meaningful
    relative to the other entries of the same run, never as a percentage.
    """

    rank: int
    cv_id: int
    full_name: str
    fusion_score: float
    lexical: EvaluationSystemScore
    semantic: EvaluationSystemScore
    coverage: EvaluationSystemScore


class EvaluationResults(BaseModel):
    """The fused ranking of a finished run, read back from results.json."""

    process_id: uuid.UUID
    applicant_count: int
    entries: list[EvaluationResultEntry]


class GuidelineCriterionEvaluation(BaseModel):
    """One pauta criterion as the pipeline judged it for a candidate."""

    criterion_description: str
    assigned_points: float
    max_points: float
    is_met: bool
    verbatim_evidence: str | None = None


class GuidelineSubfactorEvaluation(BaseModel):
    subfactor_name: str
    criteria_evaluations: list[GuidelineCriterionEvaluation] = []
    subfactor_score: float
    subfactor_max_score: float


class GuidelineFactorEvaluation(BaseModel):
    factor_name: str
    subfactors: list[GuidelineSubfactorEvaluation] = []
    factor_score: float
    factor_max_score: float


class GuidelineScoreDetails(BaseModel):
    candidate_name: str | None = None
    evaluation_summary: str | None = None
    factors_evaluation: list[GuidelineFactorEvaluation] = []
    total_score: float
    max_total_score: float
    compliance_percentage: float


class GuidelineScoreEntry(BaseModel):
    """A candidate's score against the pauta, read from scores/guideline.json.

    An applicant the pipeline could not evaluate has `score` and `evaluation`
    None and the reason in `error`; a failure is never stored as a score.

    Files written by earlier versions of the job name the breakdown `details`
    and quote `cv_id`; both are still accepted so those runs keep showing.
    """

    cv_id: int
    score: float | None = None
    evaluation: GuidelineScoreDetails | None = Field(
        default=None, validation_alias=AliasChoices("evaluation", "details")
    )
    error: str | None = None

    @model_validator(mode="after")
    def _score_and_evaluation_together(self) -> "GuidelineScoreEntry":
        # One without the other means an unknown file shape: fail loudly (502)
        # instead of listing every applicant as "No evaluado".
        if (self.score is None) != (self.evaluation is None):
            raise ValueError("score and evaluation must be both set or both null")
        return self


class GuidelineScores(BaseModel):
    """Every candidate's evaluation against the pauta for a finished run.

    `available` is false when the run has no scores/guideline.json (the
    pipeline skipped the pauta scorer); `entries` is then empty.
    """

    process_id: uuid.UUID
    available: bool = True
    entries: list[GuidelineScoreEntry]


class ApplicantProfileInfo(BaseModel):
    full_name: str | None = None
    location: str | None = None


class ApplicantWorkExperience(BaseModel):
    """A job as parsed from the CV. The pipeline's `skills` are left out on
    purpose: they are extraction output, not something the applicant wrote."""

    job_title: str | None = None
    company: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    description: str | None = None


class ApplicantEducation(BaseModel):
    level: str | None = None
    degree: str | None = None
    institution: str | None = None
    field_of_study: str | None = None
    graduation_date: str | None = None


class ApplicantCertification(BaseModel):
    name: str | None = None
    institution: str | None = None
    hours: float | None = None
    year: int | None = None


class ApplicantProfile(BaseModel):
    """An applicant's parsed CV, from enriched_data/cvs/{cv_id}.json.

    Only the CV sections are exposed; the pipeline's `enriched_data` stays
    server-side.
    """

    id: int
    profile: ApplicantProfileInfo = ApplicantProfileInfo()
    work_experience: list[ApplicantWorkExperience] = []
    education: list[ApplicantEducation] = []
    certifications: list[ApplicantCertification] = []


class ApplicantNarrative(BaseModel):
    """What Gemini returns: a Spanish explanation of one applicant's scores
    and ranking. Also passed to Gemini as the structured `response_schema`."""

    summary: str
    strengths: list[str]
    gaps: list[str]


class ApplicantExplanation(BaseModel):
    """The narrative explanation of one applicant's result in a finished run."""

    cv_id: int
    full_name: str
    rank: int
    applicant_count: int
    narrative: ApplicantNarrative


class ApplicantsFileProblemExample(BaseModel):
    """One applicant a problem was found on."""

    row: int
    applicant_id: str | None = None
    value: str | None = None


class ApplicantsFileProblem(BaseModel):
    """Something the pipeline's parser would fail on, grouped by column."""

    kind: Literal[
        "structure", "missing_section", "missing_column", "invalid_value", "unexpected"
    ]
    column: str | None = None
    message: str
    # Applicants affected, and the first few of them.
    rows: int = 0
    examples: list[ApplicantsFileProblemExample] = []


class ApplicantsFileValidation(BaseModel):
    """The applicants spreadsheet run through the pipeline's own parser."""

    valid: bool
    applicant_count: int
    problems: list[ApplicantsFileProblem]
