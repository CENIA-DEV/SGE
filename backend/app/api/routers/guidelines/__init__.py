"""Guidelines (pautas de evaluación).

Split into modules; this package re-exports the names other code imports from
`app.api.routers.guidelines`. The route modules are imported in the order their
routes must be registered on `router` (static paths before `/{guideline_id}`).
"""

# isort: off
# Route modules, in registration order: do not reorder.
from app.api.routers.guidelines.draft_routes import (
    discard_guideline_draft,
    generate_guideline_draft_endpoint,
)
from app.api.routers.guidelines.library_routes import (
    create_guideline,
    list_guidelines,
)
from app.api.routers.guidelines.detail_routes import (
    delete_guideline,
    duplicate_guideline,
    get_guideline,
    get_guideline_system_version,
    list_guideline_processes,
    update_guideline,
)

# isort: on
from app.api.routers.guidelines.documents import (
    _assert_draft_exists,
    _download_content,
    _draft_gs_url,
    _upload_content,
    _write_guideline_content,
)
from app.api.routers.guidelines.generation import (
    _adapt_generated_content,
    _clean_text,
    _run_gemini,
)
from app.api.routers.guidelines.helpers import (
    _assert_can_edit,
    _assert_can_view,
    _assert_name_available,
    _commit_or_name_conflict,
    _get_guideline_or_404,
    _has_system_version,
    _is_name_conflict,
    _name_taken,
    _permissions,
    _unique_name,
    _urls_referenced_elsewhere,
    guideline_process_counts,
)
from app.api.routers.guidelines.routers import router

__all__ = [
    "_adapt_generated_content",
    "_assert_can_edit",
    "_assert_can_view",
    "_assert_draft_exists",
    "_assert_name_available",
    "_clean_text",
    "_commit_or_name_conflict",
    "_download_content",
    "_draft_gs_url",
    "_get_guideline_or_404",
    "_has_system_version",
    "_is_name_conflict",
    "_name_taken",
    "_permissions",
    "_run_gemini",
    "_unique_name",
    "_upload_content",
    "_urls_referenced_elsewhere",
    "_write_guideline_content",
    "create_guideline",
    "delete_guideline",
    "discard_guideline_draft",
    "duplicate_guideline",
    "generate_guideline_draft_endpoint",
    "get_guideline",
    "get_guideline_system_version",
    "guideline_process_counts",
    "list_guideline_processes",
    "list_guidelines",
    "router",
    "update_guideline",
]
