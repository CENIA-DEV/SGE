"""Pydantic schemas grouped by domain.

Import from the domain module (e.g. ``app.schemas.work_group``) or from this
package, which re-exports every public schema.
"""

from app.schemas.account import ChangePassword, CompleteProfile, ProfileUpdate
from app.schemas.admin import (
    AdminBulkCreateFailure,
    AdminBulkCreateResult,
    AdminBulkCreateUsers,
    AdminCreateUser,
    AdminSetUserStatus,
    AdminUpdatePermissions,
)
from app.schemas.common import (
    ADMIN_PERMISSION_FIELDS,
    AdminPermissionFlags,
    ManagedWorkGroupBrief,
    OptionalAdminPermissionFlags,
    OptionalProfileFields,
    ProfileFields,
)
from app.schemas.evaluation_process import (
    EvaluationProcessCreate,
    EvaluationProcessRead,
    EvaluationProcessStatus,
    EvaluationProcessUpdate,
)
from app.schemas.guideline import GuidelineCreate, GuidelineRead
from app.schemas.user import UserCreate, UserRead, UserUpdate
from app.schemas.work_group import (
    WorkGroupAddMembers,
    WorkGroupAddMembersFailure,
    WorkGroupAddMembersResult,
    WorkGroupCreate,
    WorkGroupDetail,
    WorkGroupManagerRead,
    WorkGroupMemberRead,
    WorkGroupRead,
    WorkGroupUpdate,
)

__all__ = [
    "ADMIN_PERMISSION_FIELDS",
    "AdminBulkCreateFailure",
    "AdminBulkCreateResult",
    "AdminBulkCreateUsers",
    "AdminCreateUser",
    "AdminPermissionFlags",
    "AdminSetUserStatus",
    "AdminUpdatePermissions",
    "ChangePassword",
    "CompleteProfile",
    "EvaluationProcessCreate",
    "EvaluationProcessRead",
    "EvaluationProcessStatus",
    "EvaluationProcessUpdate",
    "GuidelineCreate",
    "GuidelineRead",
    "ManagedWorkGroupBrief",
    "OptionalAdminPermissionFlags",
    "OptionalProfileFields",
    "ProfileFields",
    "ProfileUpdate",
    "UserCreate",
    "UserRead",
    "UserUpdate",
    "WorkGroupAddMembers",
    "WorkGroupAddMembersFailure",
    "WorkGroupAddMembersResult",
    "WorkGroupCreate",
    "WorkGroupDetail",
    "WorkGroupManagerRead",
    "WorkGroupMemberRead",
    "WorkGroupRead",
    "WorkGroupUpdate",
]
