FROM python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

# Copy packages instead of hardlinking, since uv's cache and the target .venv
# live on different filesystems when volumes are mounted (avoids the hardlink warning).
ENV UV_LINK_MODE=copy
# `uv run` would otherwise re-sync the default groups (dev included: torch,
# sentence-transformers) on every container start. Use the env built below.
ENV UV_NO_SYNC=1

WORKDIR /app

COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

COPY . .

EXPOSE 8080
CMD ["uv", "run", "--no-dev", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080"]
