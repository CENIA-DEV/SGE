# Build context: backend/data (so the local packages can be copied).
#   docker build --platform linux/amd64 -f gcp_workflow/enrichment/Dockerfile .
FROM python:3.12-slim

ARG EMBEDDING_MODEL=Qwen/Qwen3-Embedding-0.6B

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    EMBEDDING_MODEL=${EMBEDDING_MODEL} \
    HF_HOME=/app/hf_cache

WORKDIR /app

# CPU-only torch first, so sentence-transformers does not pull the CUDA build.
COPY gcp_workflow/enrichment/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir -r /tmp/requirements.txt

# Bake the embedding model into the image so cold starts never touch Hugging Face.
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('${EMBEDDING_MODEL}')"
ENV HF_HUB_OFFLINE=1

# Pipeline logic (local packages) + this block's adapter.
COPY utils/ utils/
COPY knowledge_graph/__init__.py knowledge_graph/client.py knowledge_graph/enrichment.py knowledge_graph/search_queries.py knowledge_graph/
COPY gcp_workflow/__init__.py gcp_workflow/gcs.py gcp_workflow/
COPY gcp_workflow/enrichment/ gcp_workflow/enrichment/

# ENTRYPOINT, not CMD: Cloud Run passes the job's arguments (--process-path ...)
# as CMD, which must append to the interpreter rather than replace it.
ENTRYPOINT ["python", "-m", "gcp_workflow.enrichment.main"]
