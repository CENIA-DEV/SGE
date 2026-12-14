from enum import Enum
from typing import List

from pydantic import BaseModel, Field, field_validator

from app.schemas.evaluation_process import (
    PROCESS_NAME_MAX_LENGTH,
    PROCESS_REQUIRED_PROFILE_MAX_LENGTH,
)

_JOB_DESCRIPTION_MIN_LENGTH = 10
# A process drafts its pauta from name + "\n\n" + required_profile, so the cap
# covers both at their maximum: a saved process can always be drafted.
_JOB_DESCRIPTION_MAX_LENGTH = (
    PROCESS_NAME_MAX_LENGTH + 2 + PROCESS_REQUIRED_PROFILE_MAX_LENGTH
)


class StaffCategoryEnum(str, Enum):
    AUXILIARY = "Auxiliar"
    ADMINISTRATIVE = "Administrativo"
    TECHNICAL = "Técnico"
    PROFESSIONAL = "Profesional"
    COORDINATOR_MANAGER = "Encargado/Coordinador (jefatura intermedia)"


class Subfactor(BaseModel):
    name: str = Field(
        description="Name of the subfactor (e.g., 'Capacitación y perfeccionamiento', 'Experiencia profesional en funciones del cargo')"
    )
    criteria: List[str] = Field(
        description="List of evaluation criteria/tiers drafted for this subfactor, sorted from highest to lowest stringency."
    )


class Factor(BaseModel):
    name: str = Field(
        description="Name of the factor (e.g., 'Estudios y cursos de formación educacional y de capacitación' or 'Experiencia Laboral')"
    )
    subfactors: List[Subfactor] = Field(
        description="Subfactors applicable to this factor according to category restrictions and job offer requirements."
    )


class Stage(BaseModel):
    name: str = Field(
        description="Name of the evaluation stage (e.g., 'Evaluación Curricular')"
    )
    factors: List[Factor] = Field(
        description="Factors that comprise this evaluation stage."
    )


class GuidelineRequest(BaseModel):
    staff_category: StaffCategoryEnum
    job_description: str = Field(
        description="Detailed job description and requirements"
    )

    @field_validator("job_description")
    @classmethod
    def _validate_job_description(cls, value: str) -> str:
        length = len(value.strip())
        if length < _JOB_DESCRIPTION_MIN_LENGTH:
            raise ValueError(
                "La descripción del cargo debe tener al menos "
                f"{_JOB_DESCRIPTION_MIN_LENGTH} caracteres."
            )
        if length > _JOB_DESCRIPTION_MAX_LENGTH:
            raise ValueError(
                "La descripción del cargo supera el máximo de "
                f"{_JOB_DESCRIPTION_MAX_LENGTH} caracteres."
            )
        return value


class GuidelineEvaluationResponse(BaseModel):
    staff_category: StaffCategoryEnum
    job_title: str = Field(description="Job title or role denomination")
    education_and_training_stage: Stage = Field(
        description=(
            "Fase 1: Evaluación Curricular de Estudios y Capacitación. Incluye"
            " exclusivamente nivel educacional, títulos, capacitaciones, "
            " cursos de perfeccionamiento, diplomados o postgrados permitidos."
        )
    )
    work_experience_stage: Stage = Field(
        description=(
            "Fase 2: Evaluación Curricular de Experiencia Laboral. Incluye"
            " exclusivamente experiencia laboral general, técnica, profesional o"
            " de liderazgo de equipos según corresponda."
        )
    )

    @property
    def stages(self) -> List[Stage]:
        """The two fixed stages in evaluation order."""
        return [self.education_and_training_stage, self.work_experience_stage]
