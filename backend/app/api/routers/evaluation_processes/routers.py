"""The routers every evaluation-process route module decorates."""

from __future__ import annotations

from fastapi import APIRouter

admin_router = APIRouter(
    prefix="/admin/evaluation-processes", tags=["evaluation-processes"]
)
me_router = APIRouter(prefix="/me/evaluation-processes", tags=["evaluation-processes"])
# Machine-to-machine: the pipeline reports a finished run with a shared
# secret, not a session cookie — hence neither /me nor /admin.
callback_router = APIRouter(
    prefix="/internal/evaluation-processes", tags=["evaluation-processes"]
)
INTERNAL_TOKEN_HEADER = "X-Internal-Token"
