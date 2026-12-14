"""Shared schema building blocks reused across the API payloads."""

import uuid

from pydantic import BaseModel

# Canonical order of the admin permission flags. Kept here because it must stay
# in sync with the fields declared by AdminPermissionFlags below.
ADMIN_PERMISSION_FIELDS = (
    "can_create_admins",
    "can_create_evaluators",
    "can_manage_admin_status",
    "can_manage_evaluator_status",
    "can_edit_evaluator_profiles",
    "can_manage_work_groups",
    "can_view_all_work_groups",
    "can_view_all_processes",
)


class ManagedWorkGroupBrief(BaseModel):
    """Minimal work group reference embedded in user and process payloads."""

    id: uuid.UUID
    name: str


class AdminPermissionFlags(BaseModel):
    """Platform permission flags, disabled unless explicitly granted."""

    can_create_admins: bool = False
    can_create_evaluators: bool = False
    can_manage_admin_status: bool = False
    can_manage_evaluator_status: bool = False
    can_edit_evaluator_profiles: bool = False
    can_manage_work_groups: bool = False
    can_view_all_work_groups: bool = False
    can_view_all_processes: bool = False


class OptionalAdminPermissionFlags(BaseModel):
    """Permission flags for partial updates: omitted means "leave as is"."""

    can_create_admins: bool | None = None
    can_create_evaluators: bool | None = None
    can_manage_admin_status: bool | None = None
    can_manage_evaluator_status: bool | None = None
    can_edit_evaluator_profiles: bool | None = None
    can_manage_work_groups: bool | None = None
    can_view_all_work_groups: bool | None = None
    can_view_all_processes: bool | None = None


class ProfileFields(BaseModel):
    """Personal data a user can edit about themselves."""

    name: str
    rut: str | None = None
    position: str | None = None
    institution: str | None = None
    unit: str | None = None
    phone: str | None = None


class OptionalProfileFields(BaseModel):
    """Profile fields for partial updates."""

    name: str | None = None
    rut: str | None = None
    position: str | None = None
    institution: str | None = None
    unit: str | None = None
    phone: str | None = None
