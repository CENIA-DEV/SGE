# Build context: backend/data (so the local `parsing` package can be copied).
#   docker build --platform linux/amd64 -f gcp_workflow/preprocessing/Dockerfile .
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

COPY gcp_workflow/preprocessing/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt

# Pipeline logic (local package) + this block's adapter.
COPY parsing/ parsing/
COPY gcp_workflow/__init__.py gcp_workflow/gcs.py gcp_workflow/
COPY gcp_workflow/preprocessing/ gcp_workflow/preprocessing/

# ENTRYPOINT, not CMD: Cloud Run passes the job's arguments (--process-path ...)
# as CMD, which must append to the interpreter rather than replace it.
ENTRYPOINT ["python", "-m", "gcp_workflow.preprocessing.main"]
