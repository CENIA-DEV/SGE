"""Notify block (Cloud Function, gen 2).

Last step of the workflow: tells the app backend how the evaluation of one
selection process ended, both when it completes and when a stage fails.

    receives (JSON, from the workflow)   {"reviewer_email": ..., "process_path": ...,
                                          "status": "completed" | "failed", "error": ... | null}
    sends    (JSON, to the backend)      POST {BACKEND_URL}{BACKEND_COMPLETION_PATH}
                                         header X-Internal-Token: {INTERNAL_API_TOKEN}
                                         {"reviewer_email", "process_path", "status", "error"}

Environment:
    BACKEND_URL              base URL of the backend, e.g. https://<host>
    BACKEND_COMPLETION_PATH  endpoint path (default /api/v1/internal/evaluation-processes/completed)
    INTERNAL_API_TOKEN       shared secret the backend checks (mount from Secret Manager)

The function is invoked by the workflow with an OIDC token (no public access).
It returns the backend's status code, so a rejected notification fails the
workflow step visibly instead of being lost.
"""

import logging
import os

import functions_framework
import requests

log = logging.getLogger("notify")

REQUIRED_FIELDS = ("process_path", "reviewer_email")
VALID_STATUSES = ("completed", "failed")
DEFAULT_COMPLETION_PATH = "/api/v1/internal/evaluation-processes/completed"


def _require_env(name: str) -> str:

    value = os.getenv(name)

    if not value:
        raise RuntimeError(
            f"{name} is not set; the notify function needs it to reach the backend."
        )

    return value


def notify_backend(payload: dict) -> requests.Response:
    """POST the outcome notice to the backend and return its response."""

    url = _require_env("BACKEND_URL").rstrip("/") + os.getenv(
        "BACKEND_COMPLETION_PATH", DEFAULT_COMPLETION_PATH
    )

    return requests.post(
        url,
        json=payload,
        headers={"X-Internal-Token": _require_env("INTERNAL_API_TOKEN")},
        timeout=60,
    )


@functions_framework.http
def notify(request):

    body = request.get_json(silent=True) or {}

    missing = [field for field in REQUIRED_FIELDS if not body.get(field)]

    if missing:
        return {"error": f"missing fields: {', '.join(missing)}"}, 400

    status = body.get("status") or "completed"

    if status not in VALID_STATUSES:
        return {
            "error": f"invalid status {status!r}; expected one of {', '.join(VALID_STATUSES)}"
        }, 400

    payload = {
        "reviewer_email": body["reviewer_email"],
        "process_path": body["process_path"],
        "status": status,
        "error": body.get("error") if status == "failed" else None,
    }

    log.info(
        "notifying backend: process %s %s -> %s",
        payload["process_path"],
        status,
        payload["reviewer_email"],
    )

    response = notify_backend(payload)

    log.info("backend answered %d", response.status_code)

    try:
        backend_body = response.json()
    except ValueError:
        backend_body = response.text

    # Mirror the backend's status so the workflow step fails when the backend rejects it.
    return {
        "backend_status": response.status_code,
        "backend_response": backend_body,
    }, response.status_code
