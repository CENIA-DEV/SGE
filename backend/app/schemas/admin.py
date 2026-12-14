"""Payloads used by administrators to manage platform users."""

import uuid
from typing import Literal

from pydantic import BaseModel, EmailStr

from app.schemas.common import AdminPermissionFlags
from app.schemas.user import UserRead


class AdminCreateUser(AdminPermissionFlags):
    """Invite a new admin/evaluador by email.

    The permission flags are only applied when ``role == "admin"``.
    """

    email: EmailStr
    role: Literal["admin", "evaluador"] = "evaluador"
    group_id: uuid.UUID | None = None


class AdminBulkCreateUsers(AdminPermissionFlags):
    """Invite many users by email; admin permissions apply to the whole list."""

    emails: list[EmailStr]
    role: Literal["admin", "evaluador"] = "evaluador"
    group_id: uuid.UUID | None = None


class AdminBulkCreateFailure(BaseModel):
    email: EmailStr
    error: str


class AdminBulkCreateResult(BaseModel):
    created: list[UserRead]
    failed: list[AdminBulkCreateFailure]


class AdminSetUserStatus(BaseModel):
    """Payload for activating/deactivating a platform user."""

    is_active: bool


class AdminUpdatePermissions(AdminPermissionFlags):
    """Payload for editing an administrator's permission flags."""
