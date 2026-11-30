# Architecture

## Web application (`apps/web`)

The Next.js App Router application owns the browser-facing platform: public
pages, sign-in and registration screens, and the authenticated workspace UI.
Feature-specific code belongs under `src/features`; reusable presentation
components belong under `src/components`; external clients belong under
`src/lib`. Supabase browser authentication owns the website session. The
`/app` route group checks that session, and `/auth/extension` requests explicit
user consent before asking FastAPI for an extension authorization code.

## Chrome extension (`apps/extension`)

The Manifest V3 extension is a separate React/Vite application. Its popup,
service worker, and content-script entry points are built to stable paths so
Chrome can load the generated `dist/` folder. The service worker owns PKCE,
extension token storage, token refresh, and logout. The content script is not
registered or injected yet; saving captured text remains future work.

## API (`backend`)

The FastAPI application uses a Python `src/` layout. Supabase Auth validates
website bearer tokens. Extension authorization and session endpoints use the
existing authorization-code, session, and refresh-token models. SQLAlchemy
session creation requires an explicitly configured `DATABASE_URL`; Alembic
configuration lives outside the Python package. Capture and workspace APIs
remain to be added.

## Supabase

Supabase Auth is the identity provider and Supabase PostgreSQL is the
application database. The web app uses public client configuration. FastAPI
validates user tokens with the public Supabase publishable key; it does not use
the service-role key for ordinary authentication. Hosted and local Supabase
instances may use different database connection strings—configure the exact
connection string for the selected environment rather than relying on a
bundled database container.

## Shared package

`packages/shared` contains TypeScript contracts and a small API client shared
by JavaScript applications. The Python backend remains an independent uv
project and does not depend on pnpm.

## Local infrastructure

`infra/docker-compose.yml` runs the backend in development or production mode.
It intentionally does not start PostgreSQL; point `DATABASE_URL` at the
appropriate Supabase instance. Supabase CLI configuration is separate from
Docker Compose.
