# Build context: backend/data (so the local `scoring` package can be copied).
#   docker build --platform linux/amd64 -f gcp_workflow/guideline/Dockerfile .
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

COPY gcp_workflow/guideline/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt

# Pipeline logic (local module) + this block's adapter.
COPY scoring/__init__.py scoring/guideline.py scoring/
COPY gcp_workflow/__init__.py gcp_workflow/gcs.py gcp_workflow/
COPY gcp_workflow/guideline/ gcp_workflow/guideline/

# ENTRYPOINT, not CMD: Cloud Run passes the job's arguments (--process-path ...)
# as CMD, which must append to the interpreter rather than replace it.
ENTRYPOINT ["python", "-m", "gcp_workflow.guideline.main"]
