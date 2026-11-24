# Architecture

## Web application (`apps/web`)

The Next.js App Router application owns the browser-facing platform: public
pages, sign-in and registration screens, and the authenticated workspace UI.
Feature-specific code belongs under `src/features`; reusable presentation
components belong under `src/components`; external clients belong under
`src/lib`. Supabase browser authentication is currently scaffolded, while
workspace reads and protected server-side sessions still need implementation.

## Chrome extension (`apps/extension`)

The Manifest V3 extension is a separate React/Vite application. Its popup,
service worker, and content-script entry points are built to stable paths so
Chrome can load the generated `dist/` folder. The content script is not
registered or injected yet. Authentication handoff, workspace selection, and
saving captured text are not implemented.

## API (`backend`)

The FastAPI application uses a Python `src/` layout and exposes a minimal health
endpoint. SQLAlchemy session creation requires an explicitly configured
`DATABASE_URL`; Alembic configuration lives outside the Python package. Domain
models, repository operations, and authenticated API routes remain to be added.

## Supabase

Supabase Auth is the intended identity provider and Supabase PostgreSQL is the
intended application database. The web app uses public client configuration;
service-role credentials, when needed by trusted server code, must remain
backend-only. Hosted and local Supabase instances may use different database
connection strings—configure the exact connection string for the selected
environment rather than relying on a bundled database container.

## Shared package

`packages/shared` contains TypeScript contracts and a small API client shared by
JavaScript applications. The Python backend remains an independent uv project
and does not depend on pnpm.

## Local infrastructure

`infra/docker-compose.yml` runs the backend in development or production mode.
It intentionally does not start PostgreSQL; point `DATABASE_URL` at the
appropriate Supabase instance. Supabase CLI configuration is separate from
Docker Compose.
