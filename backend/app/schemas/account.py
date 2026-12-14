"""Payloads for the authenticated user managing their own account."""

from pydantic import BaseModel

from app.schemas.common import ProfileFields


class ChangePassword(BaseModel):
    current_password: str
    new_password: str


class ProfileUpdate(ProfileFields):
    """Editable profile fields (email is never updatable via this payload)."""


class CompleteProfile(ProfileFields):
    """First-login onboarding: profile fields + password change."""

    current_password: str
    new_password: str
