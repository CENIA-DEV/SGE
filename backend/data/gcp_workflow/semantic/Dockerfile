# Build context: backend/data (so the local packages can be copied).
#   docker build --platform linux/amd64 -f gcp_workflow/semantic/Dockerfile .
FROM python:3.12-slim

ARG EMBEDDING_MODEL=Qwen/Qwen3-Embedding-0.6B

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    EMBEDDING_MODEL=${EMBEDDING_MODEL} \
    HF_HOME=/app/hf_cache

WORKDIR /app

# CPU-only torch first, so sentence-transformers does not pull the CUDA build.
COPY gcp_workflow/semantic/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir -r /tmp/requirements.txt

# Bake the embedding model into the image so cold starts never touch Hugging Face.
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('${EMBEDDING_MODEL}')"
ENV HF_HUB_OFFLINE=1

# Pipeline logic (local modules) + this block's adapter.
COPY utils/ utils/
COPY scoring/__init__.py scoring/semantic.py scoring/
COPY gcp_workflow/__init__.py gcp_workflow/gcs.py gcp_workflow/
COPY gcp_workflow/semantic/ gcp_workflow/semantic/

# ENTRYPOINT, not CMD: Cloud Run passes the job's arguments (--process-path ...)
# as CMD, which must append to the interpreter rather than replace it.
ENTRYPOINT ["python", "-m", "gcp_workflow.semantic.main"]
