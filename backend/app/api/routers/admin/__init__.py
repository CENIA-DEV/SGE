"""Admin user management, split into submodules.

Re-exports the router and every helper other modules import from
``app.api.routers.admin``.
"""

from app.api.routers.admin.invites import (
    add_evaluator_to_group,
    generate_temp_password,
    invite_user,
    placeholder_name_from_email,
    validate_evaluator_group_assignment,
)
from app.api.routers.admin.permissions import (
    PERMISSION_LABELS,
    can_access_managed_user,
    can_create_role,
    can_edit_admin_permissions,
    can_edit_evaluator_profile,
    can_manage_status,
    ensure_can_create_role,
    has_all_admin_permissions,
    managed_evaluator_ids_query,
    resolve_granted_permissions,
)
from app.api.routers.admin.routes import (
    MAX_BULK_INVITES,
    create_user,
    create_users_bulk,
    get_user,
    list_users,
    logger,
    router,
    set_user_status,
    update_admin_permissions,
    update_user_profile,
)
from app.api.routers.admin.serialization import (
    get_user_or_404,
    load_groups_by_user,
    serialize_user,
    serialize_users,
)

__all__ = [
    "MAX_BULK_INVITES",
    "PERMISSION_LABELS",
    "add_evaluator_to_group",
    "can_access_managed_user",
    "can_create_role",
    "can_edit_admin_permissions",
    "can_edit_evaluator_profile",
    "can_manage_status",
    "create_user",
    "create_users_bulk",
    "ensure_can_create_role",
    "generate_temp_password",
    "get_user",
    "get_user_or_404",
    "has_all_admin_permissions",
    "invite_user",
    "list_users",
    "load_groups_by_user",
    "logger",
    "managed_evaluator_ids_query",
    "placeholder_name_from_email",
    "resolve_granted_permissions",
    "router",
    "serialize_user",
    "serialize_users",
    "set_user_status",
    "update_admin_permissions",
    "update_user_profile",
    "validate_evaluator_group_assignment",
]
