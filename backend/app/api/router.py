from fastapi import APIRouter

from app.api.routers.account import router as account_router
from app.api.routers.admin import router as admin_router
from app.api.routers.evaluation_processes import (
    admin_router as evaluation_processes_admin_router,
)
from app.api.routers.evaluation_processes import (
    callback_router as evaluation_processes_callback_router,
)
from app.api.routers.evaluation_processes import (
    me_router as evaluation_processes_me_router,
)
from app.api.routers.guidelines import router as guidelines_router
from app.api.routers.health import router as health_router
from app.api.routers.users_me import current_user_router
from app.api.routers.users_me import me_router as users_me_router
from app.api.routers.work_groups import admin_router as work_groups_admin_router
from app.api.routers.work_groups import me_router as work_groups_me_router
from app.users import auth_backend, fastapi_users

api_router = APIRouter()
api_router.include_router(health_router)

# Change password (authenticated): POST /auth/change-password
api_router.include_router(account_router)

# Admin: POST /admin/users (create + welcome email), GET /admin/users (list)
api_router.include_router(admin_router)

# Work groups (admin + me)
api_router.include_router(work_groups_admin_router)
api_router.include_router(work_groups_me_router)

# Guidelines (pautas)
api_router.include_router(guidelines_router)

# Evaluation processes (admin + me)
api_router.include_router(evaluation_processes_admin_router)
api_router.include_router(evaluation_processes_me_router)

# Pipeline completion callback: POST /internal/evaluation-processes/completed
api_router.include_router(evaluation_processes_callback_router)

# Peer profiles: GET /me/users/{id}
api_router.include_router(users_me_router)

# Auth: POST /auth/login, POST /auth/logout
api_router.include_router(
    fastapi_users.get_auth_router(auth_backend),
    prefix="/auth",
    tags=["auth"],
)

# Password reset: POST /auth/forgot-password, POST /auth/reset-password
api_router.include_router(
    fastapi_users.get_reset_password_router(),
    prefix="/auth",
    tags=["auth"],
)

# Current user: GET /users/me
api_router.include_router(current_user_router)
