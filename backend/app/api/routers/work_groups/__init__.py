"""Work groups: admin CRUD + evaluator membership views.

Split into submodules; re-exports both routers and the shared helpers.
"""

from app.api.routers.work_groups.access import (
    can_access_group,
    can_manage_group,
    can_manage_work_groups,
    can_view_group_member_processes,
    can_view_work_groups,
    ensure_membership,
    is_group_manager,
    require_group_access,
    require_group_manage,
    require_manage,
    require_view,
)
from app.api.routers.work_groups.admin_routes import (
    add_work_group_members,
    admin_list_member_processes,
    admin_router,
    create_work_group,
    get_work_group,
    list_work_groups,
    logger,
    remove_work_group_member,
    update_work_group,
)
from app.api.routers.work_groups.groups import (
    get_creator_name,
    get_group_or_404,
    load_managers,
    load_members,
    member_count_map,
    normalize_description,
    normalize_name,
    replace_group_managers,
    serialize_group,
    validate_group_managers,
)
from app.api.routers.work_groups.me_routes import (
    get_my_work_group,
    list_my_work_groups,
    me_router,
)

__all__ = [
    "add_work_group_members",
    "admin_list_member_processes",
    "admin_router",
    "can_access_group",
    "can_manage_group",
    "can_manage_work_groups",
    "can_view_group_member_processes",
    "can_view_work_groups",
    "create_work_group",
    "ensure_membership",
    "get_creator_name",
    "get_group_or_404",
    "get_my_work_group",
    "get_work_group",
    "is_group_manager",
    "list_my_work_groups",
    "list_work_groups",
    "load_managers",
    "load_members",
    "logger",
    "me_router",
    "member_count_map",
    "normalize_description",
    "normalize_name",
    "remove_work_group_member",
    "replace_group_managers",
    "require_group_access",
    "require_group_manage",
    "require_manage",
    "require_view",
    "serialize_group",
    "update_work_group",
    "validate_group_managers",
]
