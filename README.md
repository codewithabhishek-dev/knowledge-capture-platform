# Knowledge Capture Platform

A web-based personal knowledge platform foundation with a Next.js web app, a
Chrome Manifest V3 extension, and a FastAPI backend. Website authentication is
provided by Supabase Auth; extension connections use a separate PKCE-based
session managed by FastAPI.

## Architecture

- **Web:** Next.js App Router, React, TypeScript, Tailwind CSS, and Supabase Auth.
- **Extension:** React, TypeScript, Vite, and Chrome Manifest V3.
- **Backend:** FastAPI on Python 3.12+, SQLAlchemy, Alembic, and uv.
- **Database and identity:** Supabase PostgreSQL and Supabase Auth.
- **Monorepo:** pnpm workspaces for JavaScript packages. The backend remains an
  independent uv project.
- **Testing and automation:** Pytest, Vitest, Playwright, and GitHub Actions.

See [docs/architecture.md](docs/architecture.md) for service responsibilities
and [docs/auth-flow.md](docs/auth-flow.md) for authentication setup and flow.

## Repository structure

```text
apps/
  web/                 Next.js application; routes are under src/app/
  extension/           Chrome extension source and Vite build
backend/               Python src-layout FastAPI project and Alembic
packages/shared/       Shared TypeScript types and API client
supabase/              Supabase CLI configuration and future migrations
e2e/                   Playwright configuration and browser tests
infra/                 Docker Compose development/production profiles
docs/                  Architecture and API/auth notes
.github/workflows/     CI checks
```

## Prerequisites

- Node.js 22+ and Corepack (to activate the pinned pnpm version).
- Python 3.12+ and uv 0.13.7+.
- Docker Engine with Docker Compose v2 for container workflows.
- Chrome for loading and manually validating the unpacked extension.
- Supabase project credentials only for using Supabase-backed web features.

## Local development

Install JavaScript workspace dependencies from the repository root:

```bash
corepack pnpm install
```

Start the web app and extension build watcher:

```bash
corepack pnpm dev
```

The web app is at `http://localhost:3000`. Load `apps/extension/dist` from
`chrome://extensions` in Developer mode after its first build.

The frontend Supabase routes require public configuration. Copy the example and
set the values from the Supabase project you intend to use:

```bash
cp apps/web/.env.example apps/web/.env.local
```

## Backend setup with uv

```bash
cd backend
uv sync
uv run uvicorn knowledge_capture.main:app --reload
```

The health endpoint is `http://localhost:8000/health`; versioned API docs are
at `http://localhost:8000/api/v1/docs`. Database access is not needed for the
health endpoint. Before using database functionality, configure
`DATABASE_URL` with that environment's SQLAlchemy-compatible Supabase
connection string. Hosted and local Supabase connection settings can differ.

## Docker development

The Compose file runs the backend only; it deliberately does not create another
PostgreSQL database.

```bash
cp backend/.env.example backend/.env
# Set DATABASE_URL if you need database access.
docker compose -f infra/docker-compose.yml up --build backend
```

For the production image profile:

```bash
docker compose -f infra/docker-compose.yml --profile production up --build backend-production
```

The production Docker image runs as a non-root user. Never put real credentials
in the Dockerfile or image. Keep local values in the ignored `backend/.env` or
provide them through the deployment environment.

## Tests and checks

```bash
# JavaScript apps and shared package
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm test:e2e

# Backend
cd backend
uv sync
uv run pytest
uv run ruff check .
uv run ruff format --check .
uv run mypy src
```

Playwright needs its Chromium browser installed once with
`pnpm exec playwright install chromium`.

## Environment configuration

- `apps/web/.env.local`: `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and optionally `NEXT_PUBLIC_API_URL`.
- `apps/extension/.env`: public `VITE_WEB_APP_URL` and `VITE_API_URL` values.
- `backend/.env`: `DATABASE_URL`, Supabase settings, `SECRET_KEY`, trusted
  `EXTENSION_CLIENTS`, and CORS origins.
- `.env` files are ignored. The checked-in `.env.example` files contain no
  credentials; replace placeholder/blank values locally and never commit real
  keys. A Supabase service-role key must remain server-side.

## Current limitations

The backend has no capture creation API. The extension content script is built
but not injected. Configure the unpacked extension ID and callback in
`EXTENSION_CLIENTS` before connecting an account. See
[docs/api-contract.md](docs/api-contract.md) and
[docs/auth-flow.md](docs/auth-flow.md).
