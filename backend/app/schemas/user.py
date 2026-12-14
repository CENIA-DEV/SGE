"""User schemas exposed through the fastapi-users routes."""

import uuid
from datetime import datetime

from fastapi_users import schemas
from pydantic import Field

from app.schemas.common import (
    AdminPermissionFlags,
    ManagedWorkGroupBrief,
    OptionalAdminPermissionFlags,
    OptionalProfileFields,
    ProfileFields,
)


class UserRead(schemas.BaseUser[uuid.UUID], AdminPermissionFlags, ProfileFields):
    role: str
    created_at: datetime | None = None
    created_by_id: uuid.UUID | None = None
    created_by_name: str | None = None
    must_complete_profile: bool = False
    managed_groups: list[ManagedWorkGroupBrief] = Field(default_factory=list)
    member_groups: list[ManagedWorkGroupBrief] = Field(default_factory=list)


class UserCreate(schemas.BaseUserCreate, AdminPermissionFlags, ProfileFields):
    role: str = "evaluador"
    created_by_id: uuid.UUID | None = None
    created_by_name: str | None = None
    must_complete_profile: bool = False


class UserUpdate(
    schemas.BaseUserUpdate, OptionalAdminPermissionFlags, OptionalProfileFields
):
    role: str | None = None
    must_complete_profile: bool | None = None
