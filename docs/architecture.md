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
extension token storage, token refresh, logout and every backend call. The popup
(`src/popup/`) reads the active tab's selection on demand (`activeTab` +
`chrome.scripting`, no content script), lets the user pick an existing workspace
and tags, and saves through the service worker to the same capture API the website
uses. There is one capture library: extension captures appear in All Captures and
support the same workspace, tag, search and management features. The manifest is
generated at build time so its only host permission is the configured API origin.

## API (`backend`)

The FastAPI application uses a Python `src/` layout. Supabase Auth validates
website bearer tokens. Extension authorization and session endpoints use the
existing authorization-code, session, and refresh-token models. SQLAlchemy
session creation requires an explicitly configured `DATABASE_URL`; Alembic
configuration lives outside the Python package. Website-token REST APIs exist
for workspaces, captures (full-text search, filters, soft delete), tags and
capture-tag links; see `api-contract.md`. The capture, workspace and tag read endpoints,
`POST /captures` and `PUT /captures/{id}/tags` also accept an extension access token
(scopes `capture:read`/`capture:write`); all other writes are website-only (see
`auth-flow.md`).

## Supabase

Supabase Auth is the identity provider and Supabase PostgreSQL is the
application database. The web app uses public client configuration. FastAPI
validates user tokens with the public Supabase publishable key; it does not use
the service-role key for ordinary authentication. Hosted and local Supabase
instances may use different database connection strings—configure the exact
connection string for the selected environment rather than relying on a
bundled database container.

## Shared package

`packages/shared` contains TypeScript contracts, design tokens and helpers shared
by JavaScript applications. Its `ApiClient` is unused and deprecated; the web app
calls the backend through `apps/web/src/lib/api-request.ts`. The Python backend remains an independent uv
project and does not depend on pnpm.

## Local infrastructure

The root `docker-compose.yml` runs the `web` and `api` services (production-like);
`docker-compose.dev.yml` is an override for development (reload, source mounts).
`infra/docker-compose.yml` is a legacy backend-only file superseded by them.
The stack intentionally does not start PostgreSQL; point `DATABASE_URL` at the
appropriate Supabase instance.
