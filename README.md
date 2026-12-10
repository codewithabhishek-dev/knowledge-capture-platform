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
packages/shared/       Shared TypeScript types, design tokens and helpers (source-only package)
e2e/                   Playwright configuration and browser tests
infra/                 Legacy backend-only Compose file (superseded by root Compose files)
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
`chrome://extensions` in Developer mode after its first build (the watcher builds in
development mode, which defaults to localhost URLs). Release builds need explicit
https URLs: see `apps/extension/README.md`.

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

## Docker

Two services, both defined in the root Compose files. PostgreSQL and Auth are
provided by Supabase, so no database container is run.

| Service | Image source | Port | Health check |
|---------|--------------|------|--------------|
| `web` (Next.js) | `apps/web/Dockerfile`, build context = repo root | 3000 | `GET /` |
| `api` (FastAPI) | `backend/Dockerfile`, build context = `backend/` | 8000 | `GET /health` |

| File | Used for |
|------|----------|
| `docker-compose.yml` | Production-like stack (default): optimized images, non-root, no reload, no source mounts. |
| `docker-compose.dev.yml` | Development override: hot reload, source bind mounts, dev tools. Contains only the differences. |

### Prerequisites

- Docker Engine 23+ (BuildKit) and Docker Compose v2.20+ (`env_file.required` support).
- Supabase project credentials. **Use a development Supabase project for local Docker work**, never production.

### Environment setup

```bash
cp -n .env.example .env                    # public frontend values for Compose build args
cp -n backend/.env.example backend/.env    # API runtime settings and private credentials
cp -n apps/web/.env.example apps/web/.env  # local Next.js development
```

- `backend/.env` is injected into the `api` container at runtime via `env_file`.
  Compose forces `RELOAD=false` in the production-like stack (it also controls
  SQL echo). Backend credentials are not copied into the image.
- Docker Compose automatically reads only the repository-root `.env` (or a file
  explicitly selected with `docker compose --env-file ...`) for `${...}`
  interpolation. `apps/web/.env` is **not** automatically loaded by Compose,
  and a service `env_file` only configures a running container; it does not
  provide Docker build args. The root `.env` should contain only the public
  frontend variables shown in `.env.example`.
- `NEXT_PUBLIC_*` values are **inlined into the browser bundle at build time**,
  so the web image receives them as build args. The two Supabase settings are
  required; Compose reports an error if either is missing. `NEXT_PUBLIC_API_URL`
  defaults to the local browser-facing API URL shown in `.env.example`.
- The Supabase anon/publishable key is intended for browser use. **No
  `NEXT_PUBLIC_*` value is secret.** Never place a service-role key, database
  password, JWT signing secret, or other private API key in the root `.env` or
  pass it as a frontend build arg. Keep backend-only credentials in
  `backend/.env` or the deployment's API runtime secret store.
- `NEXT_PUBLIC_API_URL` must be reachable **from the browser**
  (default `http://localhost:8000/api/v1`), not the Compose-internal
  `http://api:8000`. For production, set it to the public HTTPS API origin and
  path, such as `https://api.example.com/api/v1`. Changing it requires
  rebuilding the `web` image.
- Add the web origin (e.g. `http://localhost:3000`) to the backend
  `ALLOWED_HOSTS` so browser requests pass CORS.

### Production-like stack

```bash
docker compose up --build
# Or run detached:
docker compose up --build -d
docker compose ps
docker compose logs -f web api
```

For production, provide the three public frontend values through the Compose
interpolation environment or an explicitly selected public-only env file.
Compose needs the same interpolation source for each command, not just for a
build:

```bash
docker compose --env-file /path/to/public-web.env up --build -d
docker compose --env-file /path/to/public-web.env ps
docker compose --env-file /path/to/public-web.env logs -f web api
```

Supply API credentials separately through `backend/.env` for local work or
the platform's runtime secret configuration. Do not use the backend env file
as a frontend build env file.

### Development stack (hot reload)

```bash
DEV="docker compose -f docker-compose.yml -f docker-compose.dev.yml"
$DEV up --build          # api: uvicorn --reload; web: next dev
$DEV logs -f web
$DEV down
```

`backend/src`, `backend/alembic`, `backend/tests`, `apps/web/src`,
`apps/web/public` and `packages/shared/src` are bind-mounted. Dependencies stay
inside the images: after changing `pyproject.toml`/`uv.lock` or any
`package.json`/`pnpm-lock.yaml`, rerun with `--build`.

### Health checks

```bash
curl http://localhost:8000/health          # {"status":"ok"}
curl http://localhost:8000/api/v1/health   # {"status":"ok"}
curl -I http://localhost:3000/             # 200
```

### Database migrations (Alembic)

Migrations are **never** run automatically on container start. Run them
explicitly, after deploying a build that contains new revisions and before
starting the API that depends on them. They run against whatever
`DATABASE_URL` is in `backend/.env`, so check it points at the intended
(non-production) Supabase project first.

```bash
docker compose run --rm --no-deps api alembic history         # list revisions (no DB connection)
docker compose run --rm --no-deps api alembic current         # revision applied to the database
docker compose run --rm --no-deps api alembic upgrade head --sql  # preview SQL only
docker compose run --rm --no-deps api alembic upgrade head    # apply
```

Call `alembic` directly, not `uv run alembic`: the production image runs as a
non-root user with a read-only, pre-built virtualenv on `PATH`, and `uv run`
would try to re-sync it. Migration scripts live in `backend/alembic/`
(`script_location` in `alembic.ini`).

### Troubleshooting

| Symptom | Cause / fix |
|---------|-------------|
| Web build says a Supabase public setting is missing | Compose reads the repository-root `.env`, not `apps/web/.env`. Copy `.env.example` to `.env`, set both required public Supabase variables, and retry. |
| Browser shows CORS or network errors calling the API | `NEXT_PUBLIC_API_URL` must be a browser-reachable URL (rebuild `web` after changing it) and the web origin must be in backend `ALLOWED_HOSTS`. |
| `web` never starts | It waits for `api` to be healthy: `docker compose logs api`. |
| `Bind for 0.0.0.0:3000 failed: port is already allocated` | Stop the local `pnpm dev`/`uvicorn` or other container using port 3000/8000. |
| `ERR_PNPM_OUTDATED_LOCKFILE` during build | `pnpm-lock.yaml` is out of sync; run `corepack pnpm install` locally and commit the lockfile. |
| `Permission denied` running `uv run …` in the api container | Use the tool directly (`alembic …`), see above. |
| `RuntimeError: DATABASE_URL must be configured` | Set `DATABASE_URL` in `backend/.env`; `/health` works without it. |
| Dev hot reload does not trigger (Docker Desktop on macOS/Windows) | File events may not propagate through bind mounts; set `WATCHPACK_POLLING=true` for `web` in `docker-compose.dev.yml`. |

> `infra/docker-compose.yml` (backend only) predates the root Compose files
> and is superseded by them.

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

- `apps/web/.env` or `.env.local`: `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and optionally `NEXT_PUBLIC_API_URL`.
- Root `.env`: public frontend build values for Compose interpolation only.
- `apps/extension/.env`: public `VITE_WEB_APP_URL` and `VITE_API_URL` values.
- `backend/.env`: `DATABASE_URL`, Supabase settings, `SECRET_KEY`, trusted
  `EXTENSION_CLIENTS`, and CORS origins.
- `.env` files are ignored. The checked-in `.env.example` files contain no
  credentials; replace placeholder/blank values locally and never commit real
  keys. A Supabase service-role key must remain server-side.

## Current limitations

Captures can be created, read, edited and deleted from the web application. The
browser extension saves the selected text of the active tab (popup, or right-click
"Save to Knowledge Capture") into the same library; it can read captures, workspaces
and tags and create captures, while other changes stay website-only. Configure the
unpacked extension ID and callback in `EXTENSION_CLIENTS` before connecting an
account. See
[docs/api-contract.md](docs/api-contract.md) and
[docs/auth-flow.md](docs/auth-flow.md).
