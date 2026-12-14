"""The router every guideline route module decorates."""

from __future__ import annotations

from fastapi import APIRouter

router = APIRouter(prefix="/guidelines", tags=["guidelines"])
