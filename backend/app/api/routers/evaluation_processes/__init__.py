"""Evaluation processes: ownership-based access + scoped admin control.

Split into modules; this package re-exports the names other code imports from
`app.api.routers.evaluation_processes`. Importing the route modules registers
their endpoints on the routers declared in `routers`.
"""

from app.api.routers.evaluation_processes.admin_routes import (
    admin_create_process,
    admin_delete_process,
    admin_download_process_applications,
    admin_evaluate_process,
    admin_get_process,
    admin_list_processes,
    admin_read_applicant_explanation,
    admin_read_applicant_profile,
    admin_read_guideline_scores,
    admin_read_process_results,
    admin_update_process,
    list_member_processes_for_group,
)
from app.api.routers.evaluation_processes.callback_routes import (
    notify_evaluation_outcome,
    process_for_folder,
    report_evaluation_completed,
    require_internal_token,
)
from app.api.routers.evaluation_processes.evaluation import (
    evaluate_process_with_file,
)
from app.api.routers.evaluation_processes.lifecycle import (
    CODE_ATTEMPTS,
    VALID_STATUSES,
    apply_update,
    create_process_for_user,
    get_process_or_404,
    next_process_code,
    normalize_name,
    normalize_optional_text,
    refresh_guideline_evaluation_flag,
    require_manage_access,
    require_owner_access,
)
from app.api.routers.evaluation_processes.me_routes import (
    create_my_process,
    delete_my_process,
    download_my_process_applications,
    evaluate_my_process,
    get_my_process,
    list_my_processes,
    read_my_applicant_explanation,
    read_my_applicant_profile,
    read_my_guideline_scores,
    read_my_process_results,
    update_my_process,
)
from app.api.routers.evaluation_processes.results import (
    gcs_errors_as_http,
    load_process_results,
    process_folder_or_404,
    read_applicant_explanation,
    read_applicant_profile,
    read_guideline_scores,
    read_process_results,
)
from app.api.routers.evaluation_processes.routers import (
    INTERNAL_TOKEN_HEADER,
    admin_router,
    callback_router,
    me_router,
)
from app.api.routers.evaluation_processes.serialization import (
    ProcessListContext,
    get_creator_name,
    load_creator_names,
    load_process_list_context,
    load_work_groups_by_creator,
    serialize_process,
    to_read,
)
from app.api.routers.evaluation_processes.storage import (
    backfill_applicant_count,
    discard_process_applications,
    download_process_applications,
)

# Imported here by other modules (work_groups) from this path.
from app.services.access import admin_has_global_process_access

__all__ = [
    "CODE_ATTEMPTS",
    "INTERNAL_TOKEN_HEADER",
    "VALID_STATUSES",
    "ProcessListContext",
    "admin_create_process",
    "admin_delete_process",
    "admin_download_process_applications",
    "admin_evaluate_process",
    "admin_get_process",
    "admin_has_global_process_access",
    "admin_list_processes",
    "admin_read_applicant_explanation",
    "admin_read_applicant_profile",
    "admin_read_guideline_scores",
    "admin_read_process_results",
    "admin_router",
    "admin_update_process",
    "apply_update",
    "backfill_applicant_count",
    "callback_router",
    "create_my_process",
    "create_process_for_user",
    "delete_my_process",
    "discard_process_applications",
    "download_my_process_applications",
    "download_process_applications",
    "evaluate_my_process",
    "evaluate_process_with_file",
    "gcs_errors_as_http",
    "get_creator_name",
    "get_my_process",
    "get_process_or_404",
    "list_member_processes_for_group",
    "list_my_processes",
    "load_creator_names",
    "load_process_list_context",
    "load_process_results",
    "load_work_groups_by_creator",
    "me_router",
    "next_process_code",
    "normalize_name",
    "normalize_optional_text",
    "notify_evaluation_outcome",
    "process_folder_or_404",
    "process_for_folder",
    "read_applicant_explanation",
    "read_applicant_profile",
    "read_guideline_scores",
    "read_my_applicant_explanation",
    "read_my_applicant_profile",
    "read_my_guideline_scores",
    "read_my_process_results",
    "read_process_results",
    "refresh_guideline_evaluation_flag",
    "report_evaluation_completed",
    "require_internal_token",
    "require_manage_access",
    "require_owner_access",
    "serialize_process",
    "to_read",
    "update_my_process",
]
