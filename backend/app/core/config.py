from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Job Matching API"
    debug: bool = False

    api_v1_prefix: str = "/api/v1"
    frontend_url: str = "http://localhost:3000"

    # Database
    database_url: str = "postgresql+asyncpg://sge:sge@db:5432/sge"

    # Auth — must be set via AUTH_SECRET in .env
    auth_secret: str
    session_lifetime_seconds: int = 60 * 60 * 24 * 7  # 7 days
    reset_password_token_lifetime_seconds: int = 60 * 60  # 1 hour

    # Session cookie
    cookie_name: str = "sge_auth"
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"

    # SMTP (email). If smtp_host is empty, emails are logged to the console.
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_secure: bool = False
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_from: str = "SGE <no-reply@sge.local>"

    # Seed users — must be set via SEED_* vars in .env
    seed_admin_name: str
    seed_admin_email: str
    seed_admin_password: str
    seed_evaluator_name: str
    seed_evaluator_email: str
    seed_evaluator_password: str

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # One project and one region for every Google Cloud feature: GCS, Gemini,
    # Workflows and the data pipeline all read these two and nothing else.
    google_cloud_project: str | None = None
    google_cloud_location: str = "us-central1"

    # Google Cloud Storage. Optional: without a bucket, applicant file uploads
    # answer 503 rather than failing at startup.
    gcs_bucket: str | None = None
    gcs_bucket_folder_applications: str = "applications"
    gcs_bucket_folder_guidelines: str = "guidelines"

    # Vertex AI / Gemini (automatic guideline generation). Optional: without
    # google_cloud_project the feature answers 503, it does not fail startup.
    gemini_model: str = "gemini-2.5-flash"
    gemini_timeout_seconds: float = 120.0

    # Google Cloud Workflows — the curricular evaluation pipeline. Optional:
    # without workflows_name, triggering answers 503.
    workflows_name: str | None = None
    workflows_timeout_seconds: float = 60.0

    # Shared secret the pipeline presents on X-Internal-Token. Without it the
    # completion callback answers 503 rather than trusting anyone.
    internal_api_token: str | None = None


@lru_cache
def get_settings() -> Settings:
    return Settings()
