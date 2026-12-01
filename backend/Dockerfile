# syntax=docker/dockerfile:1
#
# FastAPI backend image. Build context: backend/
#
# Stages:
#   base         Python + pinned uv + locked third-party dependencies
#   development  Editable install + dev tools, auto-reload (docker-compose.dev.yml)
#   production   Non-editable install, no dev deps, non-root (default target)

FROM python:3.12-slim AS base

# Pinned uv version; keep in sync with `uv_build` bounds in pyproject.toml.
COPY --from=ghcr.io/astral-sh/uv:0.13.7 /uv /uvx /bin/

# The virtualenv lives outside /app so a source bind mount (dev) cannot hide it,
# and its bin/ is on PATH so tools (uvicorn, alembic) run without `uv run`.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    PATH="/opt/venv/bin:$PATH"

WORKDIR /app

# Dependencies first (cached until pyproject.toml/uv.lock change).
# The uv cache is a BuildKit cache mount so it never ends up in an image layer.
COPY pyproject.toml uv.lock README.md ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-install-project

# Application source shared by both runtime stages.
COPY src/ ./src/
COPY alembic/ ./alembic/
COPY alembic.ini ./

# 8000 is the API port expected by docker-compose.yml and the health check.
EXPOSE 8000
# Liveness probe against the app's root /health route; inherited by both stages.
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD python -c "from urllib.request import urlopen; urlopen('http://127.0.0.1:8000/health', timeout=3)"

# ---------------------------------------------------------------------------
FROM base AS development

# Editable install + dev group (pytest, ruff, mypy) so `uv run` does not need to
# re-sync at container start and bind-mounted src/ changes are picked up live.
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen

CMD ["uv", "run", "uvicorn", "knowledge_capture.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]

# ---------------------------------------------------------------------------
FROM base AS production

# Non-editable install of the project; /app stays root-owned and read-only for `app`.
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-editable \
    && groupadd --system app \
    && useradd --system --gid app --create-home app

USER app
# No --reload in production. Run tools directly from /opt/venv/bin (not `uv run`,
# which would try to re-sync the read-only environment as the non-root user).
CMD ["uvicorn", "knowledge_capture.main:app", "--host", "0.0.0.0", "--port", "8000"]
