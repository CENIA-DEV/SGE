from __future__ import annotations

import json
import logging

from google.cloud.workflows import executions_v1

from app.core.config import get_settings

logger = logging.getLogger("app.workflows")


class WorkflowsError(RuntimeError):
    """Base for every failure raised by this module."""


class WorkflowsNotConfiguredError(WorkflowsError):
    """Raised when GOOGLE_CLOUD_PROJECT / WORKFLOWS_NAME are missing."""


class WorkflowsTriggerError(WorkflowsError):
    """Raised when the execution could not be created."""


def _workflow_path(client: executions_v1.ExecutionsClient) -> str:
    settings = get_settings()
    project = (settings.google_cloud_project or "").strip()
    workflow = (settings.workflows_name or "").strip()
    if not project or not workflow:
        raise WorkflowsNotConfiguredError(
            "La evaluación automática no está configurada."
        )
    location = (settings.google_cloud_location or "us-central1").strip()
    return client.workflow_path(project, location, workflow)


def trigger_evaluation(
    *,
    process_id: str,
    process_path: str,
    reviewer_email: str,
    guideline_path: str,
) -> str:
    """Start one pipeline execution. Returns its execution resource name.

    `process_id` is not part of the workflow's input contract — it only
    identifies the run in the logs.

    Blocking (the Workflows SDK is sync) — call it through ``asyncio.to_thread``.
    """
    settings = get_settings()

    argument: dict[str, object] = {
        # The folder every stage reads from and writes into.
        "process_path": process_path,
        "reviewer_email": reviewer_email,
        "guideline_path": guideline_path,
    }

    try:
        client = executions_v1.ExecutionsClient()
        parent = _workflow_path(client)
        execution = client.create_execution(
            request={
                "parent": parent,
                "execution": executions_v1.Execution(argument=json.dumps(argument)),
            },
            timeout=settings.workflows_timeout_seconds,
        )
    except WorkflowsNotConfiguredError:
        raise
    except Exception as exc:
        logger.exception("Could not start the evaluation workflow for %s", process_id)
        raise WorkflowsTriggerError(
            "No es posible iniciar la evaluación automática."
        ) from exc

    logger.info(
        "Started evaluation workflow %s for process %s", execution.name, process_id
    )
    return execution.name
