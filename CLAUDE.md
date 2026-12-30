# CLAUDE.md

Working instructions for Claude Code in this repository. Facts below were
verified against the source. When this file and the code disagree, trust the
code and report the discrepancy.

# Project Instructions

Before making any changes, read the root AGENTS.md.

You must follow all instructions defined in AGENTS.md,
especially the mandatory shadcn/ui component usage rules.

Do not create custom UI components when an appropriate
shadcn/ui component is available.

## 1. Project overview

A personal knowledge-capture application. Users sign in on a web application
and connect a Chrome browser extension, which is intended to save selected web
content into the user's workspaces through a backend service.

**Implemented**
- Web application: marketing landing page, sign-in and registration (Supabase
  Auth), auth callback, and an extension consent page.
- Signed-in web shell (`/app`): collapsible glass sidebar (workspaces and tags
  from the backend API, create-workspace dialog), header, `Ctrl/⌘ K` search
  palette (full-text capture search plus jumps to pages, workspaces and tags),
  settings page (Light/Dark/System theme works; other sections are marked
  unavailable), TanStack Query for server state.
- Capture management at `/app/captures` (feature code in
  `apps/web/src/features/captures/`): list with search, workspace, tag, type,
  format, creation-date and sort filters plus pagination; create (web capture
  or note), read, edit and soft-delete captures; assign and remove tags on a
  capture. See "Capture frontend" in §6.
- Workspace delete: each sidebar workspace has an actions menu with "Delete workspace"
  (`DeleteWorkspaceDialog`, `useDeleteWorkspace`). The API refuses (409) while the
  workspace has captures; its message is shown and the dialog stays open. Deleting the
  default promotes another one (backend). A view filtered to the deleted workspace
  returns to `/app/captures`.
- Tag management at `/app/tags` (feature code in `apps/web/src/features/tags/`):
  list with local name filter, create, rename (`PATCH`), delete (`DELETE`, links
  removed, captures kept). See "Tag frontend" in §6. The sidebar Tags section
  reuses the same `useTags` cache, highlights every tag in the URL, and links to
  `/app/tags` and to tag creation.
- Extension ↔ backend authorization: authorization code + PKCE (S256),
  extension sessions, rotating refresh tokens, logout and revocation, and a
  protected `GET /api/v1/extension/session` check.
- Header "Connect Extension" tab (`apps/web/src/features/extension/connect-extension-tab.tsx`): a probe
  (`CHECK_CONNECTION` via `NEXT_PUBLIC_EXTENSION_ID`, `externally_connectable`) tells unreachable / disconnected /
  connected / connected-as-another-user / error. Disconnected: click pairs automatically with no popup
  (`PREPARE_CONNECT` → `POST /extension/authorize` with the website session → `CONNECT_ACCOUNT`); another user:
  confirm dialog, then `replace: true` (the old session is revoked). Unreachable and no backend session: "Install
  Extension" (`NEXT_PUBLIC_EXTENSION_STORE_URL`, none invented) plus "Check again". See `apps/extension/README.md`.
- Database schema (Alembic) for users, workspaces, captures, tags, and
  extension auth.
- Website REST APIs (Supabase bearer token, backend-owned transactions):
  workspaces (`/api/v1/workspaces`), captures (`/api/v1/captures`, soft
  delete, idempotent create), tags (`/api/v1/tags`) and capture-tag links
  (`/api/v1/captures/{id}/tags`, `PUT` replaces the whole set). Capture search
  and filtering is `GET /api/v1/captures` with `q`, `tag_ids`, date ranges and
  `sort` (PostgreSQL full-text search over `search_vector`). Contract:
  `docs/api-contract.md`.

- Extension capture (popup in `apps/extension/src/popup/`): saves the selected text
  of the active tab into the same library as the website (one backend, one
  database, same workspaces and tags). The capture, workspace and tag read
  endpoints and `POST /captures` / `PUT /captures/{id}/tags` accept an extension
  access token through `scoped_user(scope)` in `api/dependencies.py`
  (`read_access` = `capture:read`, `write_access` = `capture:write`); other
  mutations stay website-only (extension token gets 401). `scoped_user` ends the
  dependency's read transaction (`db.rollback()`) so services can use
  `db.begin()`; this resolves the §5 transaction pitfall for these endpoints.
  Captures carry an optional `source_favicon_url` (extension: declared icon, else `/favicon.ico`; website
  captures derive `<origin>/favicon.ico` at render time via `displayFaviconUrl` in `packages/shared`; never fetched by
  the server). Right-click "Save to Knowledge Capture" (`background/context-capture.ts`) only opens a capture
  window (`popup/index.html?capture=<id>`, the popup's `CaptureScreen`); the Save button there is the only
  thing that creates a capture. Design tokens and tag colours live in `packages/shared` (`theme.css`,
  `tag-label.css`, `tag-color.ts`) and are imported by both apps. The popup uses
  a system font stack (Geist cannot be loaded in an extension page). See
  `apps/extension/README.md`.

**Not implemented** (never describe these as working)
- Vector/semantic search.
- `users` rows on website sign-up. They are created lazily: during extension
  authorization and on a user's first workspace or tag create.
- Placeholder web routes (not in the sidebar, still "coming soon"):
  `/app/recent`, `/app/workspaces`. There is no recent or archive support in the backend. No workspace rename UI, and no
  per-tag capture counts (the API offers none).
- Capture Markdown is rendered as safe headings, paragraphs, lists, code and links. Saved HTML is
  still shown as plain text; it is never rendered as HTML.
- Updated-date filters in the capture UI (the API supports them).
- Logging, a shared (multi-instance) rate-limit store, server-side route
  protection in Next.js, and readiness checks (`/api/v1/health/ready` returns a static response).

## 2. Verified technology stack

| Area | Technology (version from manifests) |
|---|---|
| Tooling | Node 22 (`.nvmrc`), pnpm 10.15.0 via Corepack (`packageManager`), pnpm workspaces (`apps/*`, `packages/*`) |
| Web (`apps/web`) | Next.js 16.4.6 App Router (Turbopack, `cacheComponents`, `partialPrefetching`, `output: "standalone"`), React 19.3.0, TypeScript 5 strict, Tailwind CSS 4.3.3, shadcn/ui (`radix-nova` style, `radix-ui`, `lucide-react`), `@supabase/ssr` + `@supabase/supabase-js`, ESLint 9, Vitest 2 + Testing Library + jsdom |
| Extension (`apps/extension`) | Manifest V3, TypeScript, Vite 6, React 19 popup, `@types/chrome`, Vitest |
| Shared (`packages/shared`) | TypeScript source-only package (`exports` point at `src/*.ts`), consumed by the web app via `transpilePackages` |
| Backend (`backend`) | Python 3.12 (`.python-version`), uv (`uv_build`, Docker image pins uv 0.13.7), FastAPI, SQLAlchemy 2.x async (`sqlalchemy[asyncio]`), psycopg 3, Alembic, pydantic-settings, PyJWT, supabase-py, uvicorn. Dev group: pytest, pytest-asyncio (`asyncio_mode = "auto"`), pytest-cov, ruff, mypy (`disallow_untyped_defs`) |
| Data and identity | Supabase PostgreSQL and Supabase Auth (no local database container) |
| Infra | Docker multi-stage images, Docker Compose, GitHub Actions, Playwright (root dev dependency) |

Next.js 16 differs from older versions. Before writing Next.js code, read the
relevant guide in `apps/web/node_modules/next/dist/docs/` (see
`apps/web/AGENTS.md`, which is generated by `next dev`; do not hand-edit it).

## 3. Repository structure

```text
apps/web/src/
  app/                    App Router routes
    (marketing)/          landing page (Server Component) + client demo component
    (auth)/auth/          login, register, extension consent pages (Client Components)
    auth/callback/        Supabase auth callback
    (app)/app/            authenticated area; layout checks the session client-side and
                          mounts QueryProvider + DashboardLayout; captures/ and settings/
                          pages are thin server wrappers around feature views
  components/ui/          shadcn/ui primitives
  components/layout/      app shell: sidebar, header, command search, search trigger, kbd
  components/providers/   AppThemeProvider (next-themes), QueryProvider (TanStack Query)
  components/shared/      EmptyState, PageHeader, PageContainer
  components/landing/     landing-page sections
  lib/                    supabase/client.ts, api-request.ts (typed backend fetch),
                          auth-navigation.ts (safe redirects), dashboard-navigation.ts,
                          format-date.ts, utils.ts (cn)
  hooks/                  use-auth-session, use-sign-out, use-mobile, use-debounced-value
  features/               auth/, captures/, workspaces/, tags/, settings/ (see README there)
apps/extension/
  public/manifest.json    MV3 manifest
  src/background/         service-worker.ts (message router), auth.ts (PKCE flow, tokens), pkce.ts
  src/popup/              React popup (talks to the worker only via messages)
packages/shared/src/      types.ts, api.ts (ApiClient, unused), index.ts
backend/
  src/knowledge_capture/
    main.py               app factory, CORS, /health, mounts api_router at /api/v1
    core/                 config.py (Settings), security.py (Supabase user auth),
                          extension_tokens.py (JWT + opaque token helpers)
    api/dependencies.py   get_extension_principal (extension bearer auth; queries the DB)
    api/v1/router.py      /health and /extension routers
    api/v1/endpoints/     health.py, extension_auth.py
    services/             extension_auth.py: business rules + DB access + transactions
    schemas/              Pydantic request/response models
    models/               SQLAlchemy models (registered in models/__init__.py)
    db/session.py         Base, lazy async engine, get_db
    repositories/         empty package (no repository layer yet)
  alembic/                ACTIVE migrations (alembic.ini: script_location = %(here)s/alembic)
  migrations/             unused leftover scaffold: never add migrations here
  tests/                  api/, services/, migration + metadata tests, integration/ (uv workspace member)
e2e/                      Playwright config + tests
docs/                     architecture.md, api-contract.md, auth-flow.md
infra/docker-compose.yml  legacy backend-only Compose (superseded by the root Compose files)
```

## 4. Architecture guidelines

- Boundaries: the web application owns UI and the Supabase browser session.
  The backend service owns the API, extension auth, and all server-side
  authorization. The extension service worker is the only owner of extension
  tokens.
- The backend is an independent uv project and never depends on pnpm packages.
  `packages/shared` is the place for code shared between JS apps. Today only
  the web application imports it (one type), and the extension does not use it.
- Backend request flow as implemented: **endpoint → dependencies (DB session,
  user or extension principal; auth dependencies may query the DB) → service
  (rules, queries, transaction) → models**. Introduce a repository layer only
  when a task needs it, then use it consistently for that domain.
- FastAPI `Depends` is the project's dependency-injection mechanism.
- Do not add new architectural patterns, frameworks, or dependencies without a
  stated reason and approval.
- Keep `docs/` accurate. When behavior changes, update the matching doc in the
  same task or report that it is stale (`docs/architecture.md` still describes
  `infra/docker-compose.yml` as the Docker setup).

## 5. Backend conventions

**Endpoints and versioning.** Add endpoint modules under `api/v1/endpoints/`
and include them in `api/v1/router.py` with a prefix and tag. All public API is
under `/api/v1` (`settings.API_V1_STR`). Handlers parse input, resolve
dependencies (including authentication and scope), call a service, and return
a schema. Business rules and queries belong in services. Use
`Annotated[..., Depends(...)]` as existing code does.

**Scope checks.** Scope is authorization at the endpoint boundary. The existing
`/extension/session` handler checks `capture:read` inline. For new endpoints,
add a reusable scope dependency (for example `require_scope("capture:write")`
built on `get_extension_principal`) with the first endpoint that needs it, and
use it everywhere afterwards rather than copying the inline check.

**Schemas.** Pydantic v2 models in `schemas/<domain>.py`. Request models use
`ConfigDict(extra="forbid")` and explicit `Field` constraints (lengths,
patterns, `Literal`). Set `response_model` on endpoints.

**Models.** SQLAlchemy 2.0 typed style: `Mapped[...]` + `mapped_column`,
`PG_UUID(as_uuid=True)`, `DateTime(timezone=True)`. Ownership is enforced in
the schema with composite foreign keys (for example
`captures(workspace_id, user_id) → workspaces(id, owner_user_id)`). Keep that
pattern for new owned tables. Register every model in `models/__init__.py`
(Alembic `env.py` imports it for autogenerate).

**IDs and timestamps.**
- Primary keys are UUIDs with `server_default=func.gen_random_uuid()`, except
  `users.id` (the Supabase Auth user id) and `captures.id`, which has **no
  default**. Code that inserts captures must supply the UUID (`uuid4()`).
  `client_capture_id` is the client idempotency key, unique per user.
- Timestamps are timezone-aware UTC: `DateTime(timezone=True)` columns,
  `server_default=func.now()` for row times, and `datetime.now(UTC)` in Python.
  Never use naive datetimes.

**Database sessions and transaction ownership.**
- `get_db` yields one `AsyncSession` per request from a lazily created engine
  (`DATABASE_URL` required, `pool_pre_ping=True`). FastAPI caches it, so every
  dependency and the handler in a request share the same session.
- Current pattern: services own write transactions with
  `async with db.begin():` and use `select(...).with_for_update()` for
  check-then-update of credentials.
- **Pitfall (verified):** an `AsyncSession` starts a transaction automatically
  on its first query. `get_extension_principal` queries the shared session, so
  a service that then calls `db.begin()` fails with `InvalidRequestError: A
  transaction is already begun on this Session`. The endpoints that use
  `scoped_user` (extension-capable capture, workspace and tag routes) avoid it by
  calling `db.rollback()` after the session lookup; real-database tests cover that.
  `get_extension_principal` itself (used by `/extension/session`) has no writing
  service behind it. The fake-session unit tests will not catch this mistake.
- Rule: exactly one layer owns the transaction in each request. Before adding
  an endpoint that uses a DB-querying dependency together with a service that
  writes, get approval for one consistent fix. Options: end the dependency's
  read-only transaction after its lookup, or move transaction ownership to
  request scope and have services only `flush`. Do not scatter ad-hoc
  `commit()` calls through handlers.
- Async SQLAlchemy only. Do not call blocking IO in `async def` code.
  (`core/security.get_current_user` is a sync dependency, which FastAPI runs in
  a threadpool.)

**Errors.** Raise `HTTPException` with a generic, non-revealing `detail`
(errors are JSON `{"detail": ...}`). Map upstream outages to 503 (see
`core/security.py`). Chain with `raise ... from exc`, and never swallow
exceptions silently.

**Configuration.** All settings live in `core/config.py` (`Settings`,
pydantic-settings, case-sensitive, unknown variables ignored). The module-level
`settings` object is built once at import time from the process environment
and `.env` in the working directory (`backend/.env` when run from `backend/`).
Changing environment variables after import has no effect. SQLAlchemy `echo` is
always off (it used to follow `RELOAD` and slowed every request).

**Logging.** No logging is configured yet. If you add it, use stdlib
`logging`, and never log tokens, authorization codes, PKCE verifiers, keys,
`DATABASE_URL`, or auth request bodies.

**Migrations (Alembic, from `backend/`).**
- Use the command table in §8 to know which commands connect to a database.
- Autogenerate (`uv run alembic revision --autogenerate -m "..."` or
  `make database-revision MESSAGE="..."`) connects to `DATABASE_URL`. Point it
  at a local or disposable database, never production. Review every generated
  file. Supabase `auth` schema tables are excluded by `include_object`.
- Raw SQL (RLS, policies, grants) goes through `op.execute` with a working
  `downgrade`.
- Never edit a migration that may have been applied. Add a new one.
- Add a unit test for non-trivial migrations (pattern:
  `tests/test_*_migration.py`, which load the file and mock `op`).

## 6. Frontend conventions (`apps/web`)

- Default to Server Components. Add `"use client"` only for state, effects,
  browser APIs, or Supabase browser auth. Push interactivity into small client
  leaf components (pattern: `(marketing)/page.tsx` server + `ProductDemo.tsx` client).
- Placement:
  - Route files go in `src/app`.
  - Feature-owned components, hooks, and API calls go in
    `src/features/<feature>/` (per its README).
  - Generic reusable hooks go in `src/hooks/`. This is the `hooks` alias in
    `components.json`, where the shadcn CLI writes hooks; the directory does
    not exist yet.
  - Shared UI goes in `src/components`, and clients and helpers in `src/lib`.
  - Import via the `@/` alias.
- UI: reuse `src/components/ui` (shadcn/ui) before writing primitives. Add new
  ones with the shadcn CLI per `components.json`. Merge classes with `cn()`
  from `@/lib/utils`. Tailwind v4 is configured through `globals.css` and the
  Turbopack loader (there is no tailwind.config file).
- Supabase: use `createSupabaseBrowserClient()` from `@/lib/supabase/client`.
  It requires `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  and throws without them, which also breaks `next build` prerendering.
- Backend calls: the current pattern is `fetch` from a Client Component to
  `process.env.NEXT_PUBLIC_API_URL` (a browser-reachable URL) with the Supabase
  access token as a Bearer token (see `(auth)/auth/extension/page.tsx`).
  - Do **not** adopt the shared `ApiClient` as-is. It converts every failure
    into `{ success: false }`, assumes JSON responses, hard-codes a default
    base URL, and uses drifted types (§10).
  - When several calls need shared handling, propose a small typed wrapper in
    `src/lib` that surfaces HTTP status and errors explicitly.
  - Fixing or removing `ApiClient` is a separate task.
- Redirect targets taken from query strings must go through `safeInternalPath`
  and the helpers in `src/lib/auth-navigation.ts`.
- Every async UI handles loading, error (`role="alert"`), and empty states.
  Follow the auth pages or `features/captures/capture-list.tsx`.
- Keep semantic HTML, labels, `aria-*`, keyboard access, and responsive
  Tailwind breakpoints.
- React Hook Form and Zod are NOT installed (despite earlier plans). Forms use
  controlled inputs plus typed validation helpers that mirror the backend limits
  (`features/workspaces/validation.ts`, `features/captures/capture-validation.ts`).
  Propose a library (for example zod) instead of adding one
  silently.
- Only `NEXT_PUBLIC_*` values reach the browser, and they are inlined at build
  time. Never put service-role or secret keys in web code or web env files.

### Tag frontend (`apps/web/src/features/tags/`)

- `use-tags.ts` is the only tag data layer: `useTags` (one page, `limit=100`),
  `useCreateTag`, `useRenameTag`, `useDeleteTag`. Mutations edit the `["tags"]`
  cache directly (alphabetical, case-insensitive, like the API) instead of
  refetching. Rename also rewrites `["captures","tags",id]` entries; delete
  removes the tag from them and invalidates `["captures","list"]`.
- `tag-validation.ts` mirrors the backend (1-100 chars after trimming, no
  control characters, case-insensitive duplicate hint). The backend stays
  authoritative: 409 "A tag with this name already exists" is shown in the dialog.
- `TagFormDialog` is one dialog for create and rename; `DeleteTagDialog` stays
  open on error; `TagsView` is the page. The capture tag editor sends the whole
  set on every change (`PUT` replaces) and each badge has a remove button.
  `ActiveTagFilters` shows URL tag filters as removable chips; a tag/workspace
  id in the URL that the API reports as 404 offers a "clear filter" action.
- **Tags in the capture dialog:** `TagField` (chips + `TagPicker` popover, existing
  tags only) sits in `CaptureForm`; the form submits the complete `tagIds`.
  `CaptureEditorDialog` saves the capture first (POST, or PATCH of changed fields),
  then `PUT /captures/{id}/tags` with the full set. A new capture with no tags, or an
  edit whose tag set is unchanged, makes no PUT. When editing, the capture's current
  tags must load first (otherwise the form is replaced by an error with retry, so a
  save can never wipe tags). If the capture is saved but the PUT fails, the dialog
  says so, keeps the selection, and "Retry saving tags" repeats only the PUT (no second
  capture, no repeated PATCH); closing then still opens the created capture. Other
  field edits after such a failure are not saved by the retry. `useReplaceCaptureTags()`
  takes `{ captureId, tagIds }` as variables.
- **Paper-label look:** tags render as `TagLabel` (luggage-tag silhouette, punched hole,
  CSS in `globals.css` under `.tag-label`, no theme colours in components) and
  `HangingTags` (one thread into the first label, labels wrap below). Used on capture
  cards (the card draws the hole and thread), the detail view and the Tags page; the
  capture dialog keeps its `Badge` chips. Colours: `tag-color.ts` assigns a palette slot
  per tag from the tag list only (oldest first, preferred slot from an id hash, else the
  least-used slot), via `useTagColorIndex`; no storage. Up to 12 tags are all different,
  then colours are shared evenly. The 12 palette entries in `globals.css` must match
  `TAG_PALETTE_SIZE`.
- **Tags in the list:** `GET /captures` returns each capture's `tags`; `useCaptures` writes them
  into the `["captures","tags",id]` cache, so cards make no per-capture request.
- **Favourite tags:** `tags.is_favorite` (migration `0001baseline`) is set with
  `PATCH /tags/{id}` `{is_favorite}` (`useSetTagFavorite`). The star button on `/app/tags` toggles it;
  `favouritesFirst` pins favourites first there and in the sidebar Tags list.
- **Favorite captures:** `captures.is_favorite` (migration `0001baseline`) is set
  with `PATCH /captures/{id}` `{is_favorite}` through `useSetCaptureFavorite` (heart button in `CaptureDetail`;
  red when set; optimistic: caches change at once and roll back on error; removing a favorite on
  `/app/favorites` also closes the open detail). `/app/favorites` (sidebar "Favorites") is `<CapturesView favoritesOnly />`: the normal
  capture browser with `filters.isFavorite` (never in the URL) sent as `is_favorite=true`. A starring
  PATCH keeps `updated_at`.
- Gaps: no per-tag capture counts; only the first 100 tags are loaded; no inline tag creation in the dialog.

### Capture frontend (`apps/web/src/features/captures/`)

Route: `/app/captures` (`(app)/app/captures/page.tsx`: Suspense wrapper around
`CapturesView`; `export const instant = false` as in the other pages that read
search params). Master-detail layout: list left, reading pane right; below
`lg` the detail replaces the list and the toolbar hides.

- **URL state** (`capture-query.ts`, the single source of truth): `q`,
  `workspace` (sent as `workspace_id`), repeated `tag` (sent as repeated
  `tag_ids`, AND semantics), `type`, `format`, `from`/`to` (calendar days, sent
  as UTC day bounds), `sort`, `page` (zero-based, page size 25) and `capture`
  (the open capture). Defaults are omitted. `sort=relevance` is only valid with
  `q` (the API answers 422 otherwise); the parser falls back to the default.
  Dialog state is never in the URL.
- **Server state** (`use-captures.ts`): keys `["captures","list"|"detail"|"tags"|"search", ...]`.
  Create/update/delete invalidate the lists and the search palette (`"search"`).
  Update writes the PATCH response into the detail cache (no detail refetch);
  delete removes detail and tag cache entries; tag replacement (`PUT`, whole
  set) writes the result and invalidates lists (tag filters may change).
  The list uses `keepPreviousData`; the detail view uses the clicked list row
  as placeholder data.
  The list also refetches every 15 s (paused while the tab is hidden) and on tab focus
  (`LIBRARY_REFRESH_MS` in `use-captures.ts`), so captures saved by the browser extension appear
  without a manual refresh; there is no push channel. Queries never retry 4xx answers (`QueryProvider`).
- **Components:** `CapturesView` (URL + layout), `CaptureFiltersBar`
  (toolbar + Filters popover), `CaptureList`/`CaptureListItem`, `CaptureDetail`,
  `CaptureTags` + `TagPicker` (shared by the tag editor and the tag filter),
  `CaptureEditorDialog` + `CaptureForm` (one dialog/form for create and edit),
  `DeleteCaptureDialog` (AlertDialog; stays open on error).
- **Validation:** `capture-validation.ts` mirrors the backend limits (title
  1-500, content 1-1,000,000, http/https URL up to 2048, URL required unless
  the type is `note`). Edits send only changed fields (`capture-changes.ts`);
  the capture type is not editable.
- **Errors** (`lib/api-request.ts`, `ApiError` with `status`): 401 shows a
  session-expired message, string `detail` is shown as is (404, 409), a 422
  `detail` array becomes "field: message", network failures are status 0, and
  204 resolves to `undefined`.
- **Content is always rendered as text** (`whitespace-pre-wrap`), whatever the
  `content_format`. Never render capture HTML.
- **Known backend gaps:** no total count (pagination is Previous/Next, "Next"
  is enabled when a full page came back), no source-domain filter.
- **Brand:** the mark's geometry is `packages/shared/src/brand.ts`, its colours and loading animation
  `logo.css`; render it with `components/shared/brand.tsx` (`BrandMark`, `BrandName`, `BrandLoader` for
  full-area loading) and `popup/brand-mark.tsx`. The static icons (`app/icon.svg`, `favicon.ico`,
  `apple-icon.png`, extension `icon-128.png`) repeat that geometry and must be regenerated if it changes.
- **Theme and design:** tokens live in `globals.css` (`:root` = light, `.dark`).
  `--muted`/`--secondary`/`--accent` are the shadcn surface tokens; the landing
  pages' blue (matching the logo) is `--brand`. Glass material: `--glass-surface`,
  `--glass-field` (form fields), `--glass-border`, `--glass-shadow`, utilities
  `glass`, `app-backdrop`, `shadow-glass`. One radius for everything:
  `--radius` = 0.375rem (Tailwind `rounded-md`); every `--radius-*` step maps to
  it. `AppThemeProvider` forces dark outside `/app`. After editing
  `globals.css`, restart `next dev` if styles look stale (Turbopack cache).
- **Do not** run `shadcn add` without backing up `components/ui/button.tsx`: the
  CLI overwrites it.

## 7. Chrome extension conventions (`apps/extension`)

- Entry points are fixed by `vite.config.ts` (`background/service-worker.js`,
  `popup/index.html`). Keep these output paths stable,
  because the manifest references them.
- **The service worker owns auth.** PKCE generation (`pkce.ts`), the
  `chrome.identity.launchWebAuthFlow` flow, token storage, refresh (a single
  in-flight refresh and a 60 s early-refresh window), and logout live in
  `background/auth.ts`.
- **Token storage as implemented:**
  - Tokens are stored in `chrome.storage.local`.
  - The pending PKCE verifier and state are stored in `chrome.storage.session`.
  - `service-worker.ts` calls `setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" })`
    on both areas and every action waits for it, failing closed if Chrome refuses.
    Verified in Chrome for Testing 159 (S2 in §12).
  - Never expose tokens to the popup or content scripts.
  - Never use `localStorage` or any other storage that web pages can reach.
- **Messaging:**
  - The worker handles `AUTH_STATUS`, `AUTH_CONNECT`, `AUTH_DISCONNECT` (sent
    by the popup) and `PING`. It rejects senders that fail
    `isTrustedExtensionPage` and replies with `{ data } | { error }`.
  - Website messages (`onMessageExternal`: `CHECK_CONNECTION`, `PREPARE_CONNECT`, `CONNECT_ACCOUNT`) are
    accepted only from the website origin; replies add an optional `code` (`account_mismatch`).
  - New message types must follow the same sender validation and reply shape.
  - Messages from content scripts, once added, are untrusted input.
- Config: `VITE_API_URL` and `VITE_WEB_APP_URL` are public URLs, not secrets.
  `vite.config.ts` (with `src/build-config.ts`) generates the manifest: its only
  `host_permissions` entry is the API origin. `vite build` is a production build
  and fails unless both URLs are https; use `build:dev` for localhost defaults.
  Request only the permissions you need (currently `activeTab`, `contextMenus`,
  `identity`, `notifications`, `scripting`, `storage`).
- There is no client secret. The extension is identified by its Chrome ID,
  which the backend matches against `EXTENSION_CLIENTS`.

## 8. Database and authentication

**Tables** (Alembic head `0001baseline`, a squash of the earlier migrations; a database that ran the old chain must be re-stamped once with `alembic stamp 0001baseline`)
- `users`: app profile. Primary key = foreign key to `auth.users.id`
  (cascade). Created lazily (`INSERT … ON CONFLICT DO NOTHING`) during
  extension authorization and on a user's first workspace or tag create.
- `workspaces`: `owner_user_id`. `GET /workspaces` creates a "Default" workspace (and the `users` row) when the
  user has none, so website and extension can save without setup; it is the one read that writes. Case-insensitive unique name per owner, and at
  most one default workspace per owner.
- `captures`: owned by `user_id`, belongs to a workspace of the same owner
  (composite foreign key). Optional `extension_session_id` (same owner), soft
  delete via `deleted_at`, generated full-text `search_vector` (GIN index),
  idempotency key `(user_id, client_capture_id)`.
- `tags`, `capture_tags`: per-user tags with owner-consistent composite
  foreign keys.
- `extension_authorization_codes`, `extension_sessions`,
  `extension_refresh_tokens`: extension auth state. Codes and refresh tokens
  are stored only as SHA-256 hashes.

**Website auth.** Supabase Auth handles sign-in in the browser.
`core/security.get_current_user` validates the bearer token by calling
Supabase `auth.get_user` with the **publishable key** (not the service role).
Only Supabase answers that reject the token (400/401/403/404/422) return 401; every other failure (429, timeouts, 5xx) returns 503, and the status and code are logged (never the token). The web `apiRequest` refreshes the session once (shared by parallel requests) and retries after a 401. **Only the browser client refreshes the website session:** Supabase rotates the refresh token on every refresh, so a second refresher or a lost cookie revokes the session. `proxy.ts` therefore only reads the session cookie and verifies the access token's signature locally (`getClaims(jwt, { allowExpired: true })`). It never refreshes or writes cookies; an expired but properly signed session may load protected pages, and the browser restores it. Tokens that are not JWT-shaped or carry the extension audience are refused by the backend without asking Supabase. A verified token is
cached in memory for 30 s (`AUTH_CACHE_TTL_SECONDS`), so a signed-out token can still be
accepted for up to 30 s; failures are never cached.

**Extension auth** (implemented in `services/extension_auth.py`; the flow is in
`docs/auth-flow.md` and the contract in `docs/api-contract.md`)
- `client_id` must be a 32-character `[a-p]` Chrome ID. `redirect_uri` must
  exactly equal that ID's `EXTENSION_CLIENTS` entry and be
  `https://<id>.chromiumapp.org/`.
- Authorization codes live 120 s, are single use (consumed under a row lock),
  and require S256 PKCE (constant-time comparison).
- Access tokens are JWTs signed with `SECRET_KEY` (at least 32 bytes, or the
  endpoint returns 503) using `settings.ALGORITHM` (default `HS256`). They
  last 15 minutes and have audience `knowledge-capture-extension`. Each request
  also checks that the DB session is active (`get_extension_principal`), so
  revocation takes effect immediately.
- Refresh tokens are opaque and rotate on use. **Reusing an already-used token
  revokes the session** (`refresh_token_replay`). Sessions last 30 days.
- Scopes are `capture:read` and `capture:write`. Enforce them per endpoint
  (§5, Scope checks).

**Authorization rules**
- Every query on user-owned data filters by the authenticated user's id. Never
  trust ids, ownership, or roles sent by a client.
- Row-level security exists only for `workspaces` (policy
  `workspaces_owner_access`, migration `0001baseline`), and `docs/auth-flow.md`
  states that migration has not been applied. See open issue S1 in §12.
- The backend connects with the `DATABASE_URL` role, which usually bypasses
  row-level security. RLS never replaces ownership filters in backend queries.
- Website and extension sessions are independent. Website Supabase refresh
  tokens are never sent to the extension.

**Database commands: which ones connect** (run from `backend/`; inside Docker,
use `docker compose run --rm --no-deps api alembic …`)

| Connects to `DATABASE_URL`? | Commands |
|---|---|
| No (reads migration files only) | `alembic history`, `alembic heads`, `alembic show <rev>`, `alembic revision -m "..."` (without `--autogenerate`), `alembic upgrade head --sql` (offline SQL preview; `DATABASE_URL` must be set, but no connection is made) |
| Yes, read-only | `alembic current`, `alembic check`, `alembic revision --autogenerate`; Make targets `database-current`, `database-check`, `database-revision` |
| Yes, **writes schema** | `alembic upgrade`, `alembic downgrade`, `alembic stamp`; Make target `database-upgrade` |

- Commands that connect use whatever `backend/.env` (or the environment)
  points at, which may be a live Supabase project. Check the target first.
- Never run a writing command without explicit permission, and never against
  production during local work.

## 9. Testing

Commands (verified against the manifests and CI):

```bash
# JS (repo root)
corepack pnpm lint                                         # web ESLint
corepack pnpm typecheck                                    # web, extension, shared
corepack pnpm test                                         # Vitest: web, extension, shared
corepack pnpm --filter @knowledge-capture/web build        # needs NEXT_PUBLIC_SUPABASE_URL/_ANON_KEY
corepack pnpm --filter @knowledge-capture/extension build  # writes apps/extension/dist
corepack pnpm test:e2e                                     # Playwright; starts next dev on :3217
                                                           # first run: pnpm exec playwright install chromium
# Backend (from backend/)
uv sync                                  # installs the dev group by default
uv run ruff check . && uv run ruff format --check .
uv run mypy src
uv run pytest                            # integration tests skip without TEST_DATABASE_URL (see below)
```

- **Most backend tests do not use PostgreSQL; the integration tests do.**
  - Extension-auth service tests use in-memory fakes (`FakeAsyncSession`);
    `tests/api/test_*.py` cover authentication and request validation with a
    mocked session.
  - Migration tests load the migration file and mock `op`.
  - `tests/integration/` (database, delete rules, and the workspace, capture
    and tag APIs) runs real SQL (`FOR UPDATE`, `ON CONFLICT`, composite
    foreign keys, concurrency) and is skipped unless `TEST_DATABASE_URL` is
    set. CI sets it. Use a database with timezone UTC.
  - The extension auth lifecycle (code use, expiry, PKCE, rotation, replay
    revocation, logout) is covered on real PostgreSQL by
    `tests/integration/test_extension_auth_flow.py`; RLS behavior is not tested.
- **New database-backed tests:**
  - Use `TEST_DATABASE_URL` pointing at a disposable local Postgres prepared
    like CI's (a stub `auth` schema with `auth.users`, the `authenticated`
    role, and `auth.uid()`).
  - Never point tests at Supabase.
- **Settings in tests:** patch the imported object, e.g.
  `monkeypatch.setattr(settings, "SECRET_KEY", ...)` (as the existing tests
  do). `monkeypatch.setenv` has no effect on `settings` after import, so the
  `setenv` calls in `tests/conftest.py` do not change it. Running pytest from
  `backend/` loads `backend/.env` at import. Tests must not rely on, print, or
  hit services configured there.
- Test locations:
  - Backend API tests: `tests/api/`. Service tests: `tests/services/`.
    Migration and metadata tests: `tests/` root.
  - Web tests are colocated (`*.test.ts(x)`), as are extension tests
    (`background/*.test.ts`).
  - E2E tests: `e2e/tests/` (currently only the home page).
- `src/background/service-worker.ts` has no tests. Add them when touching
  message handling or storage setup.
- New behavior needs tests, and bug fixes need a regression test. Auth changes
  need tests for the rejection paths: expired, replayed, wrong client, wrong
  scope, and another user's data.
- Report only tests you actually ran, with their real output. If something
  could not run, say so.

## 10. Conventions for dependencies, formatting, contracts and env vars

**Dependencies**
- JS: `corepack pnpm --filter <package-name> add <dep>` (add `-D` for dev
  dependencies; `-w` only for root tooling).
- Python (from `backend/`): `uv add <dep>`, or `uv add --dev <dep>` for the dev
  group.
- Always commit the updated `pnpm-lock.yaml` / `backend/uv.lock`. CI installs
  with `pnpm install --frozen-lockfile` and `uv sync --locked`, and the Docker
  images use frozen installs.
- Ask before adding any new dependency.

**Formatting and naming**
- `.editorconfig`: UTF-8, LF, final newline, 2-space indentation (4 for
  Python, tabs in Makefile).
- Python: `ruff format` and `ruff check`. Settings in `pyproject.toml`: line
  length 100; `T20` forbids `print`; `PTH` prefers `pathlib`.
- TypeScript: ESLint (`apps/web/eslint.config.mjs`). No Prettier is
  configured, so do not add one without approval.
- TS component files use kebab-case (`components/landing/hero-section.tsx`).
  `ProductDemo.tsx` is an existing exception, not the pattern.
- Commit messages use Conventional Commits (`feat:`, `fix:`, `ci:`, `docs:`,
  …), as in recent history.

**API contract changes.** Change these together in one task: the backend
Pydantic schema, `docs/api-contract.md`, the matching types in
`packages/shared/src/types.ts`, and every client that calls the endpoint (web
and/or extension). `packages/shared/src/types.ts` currently does **not** match
the backend: `Workspace.owner_id` vs `owner_user_id`, `Item` vs `captures`,
and `WorkspaceMember` has no backing table. Align any type you touch with the
backend models and schemas, and don't add more drift.

**Environment variables.** When adding or renaming one, update all of these in
the same task:
- the backend `Settings` (or the frontend code that reads it);
- the matching `.env.example` (`backend/`, `apps/web/`, `apps/extension/`);
- the docs (README, `docs/auth-flow.md`).

Things to keep in mind:
- The backend ignores unknown names, so a misspelled variable fails silently
  as an unset value.
- `NEXT_PUBLIC_*` and `VITE_*` values are compiled into bundles, so changing
  them requires a rebuild. They must never contain secrets.

## 11. Docker and CI/CD

- `docker-compose.yml` is the production-like stack:
  - `web`: build context = repo root, `apps/web/Dockerfile`, Next standalone,
    runs as user `node`, port 3000.
  - `api`: context `backend/`, target `production`, runs as user `app`,
    port 8000.
  - Both join the network `knowledge-capture`.
  - `docker-compose.dev.yml` is an override containing only the dev
    differences (reload, source mounts). The README's "Docker" section has the
    commands.
- Secrets come in at runtime from `backend/.env` (`env_file`) and are never
  `COPY`'d into images (the `.dockerignore` files exclude `.env*`).
  `NEXT_PUBLIC_*` values are web **build args**
  (`docker compose --env-file apps/web/.env build`).
- The API image has a pre-built venv on `PATH` and runs as non-root. Run tools
  directly (`docker compose run --rm --no-deps api alembic history`), not via
  `uv run`, which fails there. Migrations never run when a container starts.
- Health checks: API `GET /health` (Dockerfile `HEALTHCHECK`), web `GET /`.
- Dockerfile rules:
  - Multi-stage builds.
  - Copy dependency manifests before source code.
  - Pin versions (uv image tag, pnpm version, Node major).
  - Add a short comment explaining each hard-coded value.
  - Do not add a PostgreSQL container.
- CI:
  - `.github/workflows/frontend-ci.yml`: lint, typecheck, Vitest for web and
    shared, Playwright, Next build.
  - `.github/workflows/backend-ci.yml`: `uv sync --locked`, ruff, mypy,
    migrations + `alembic check` against a CI Postgres, pytest with coverage.
  - The extension is not built or tested in CI. Run its typecheck, tests, and
    build locally when you change it.
  - Don't change workflows unless the task requires it.
- Ask before destructive Docker commands (`down -v`, `system prune`, image or
  volume removal).

## 12. Security requirements

**Rules**
- Validate all external input with Pydantic or typed checks at the boundary.
- Authenticate every non-public endpoint, enforce scope and ownership in the
  backend, and prevent IDOR by scoping queries to the current user.
- Use SQLAlchemy expressions or bound parameters only. Never build SQL with
  string formatting. (`op.execute` with static DDL in migrations is fine.)
- Store only hashes of codes and refresh tokens. Compare secrets in constant
  time. Restrict redirects to exact registered callbacks or internal paths.
- Secrets stay server-side: the Supabase service-role/secret key, `SECRET_KEY`,
  and `DATABASE_URL` never appear in web or extension code, `NEXT_PUBLIC_*`,
  `VITE_*`, images, logs, or reports.
- Do not read or print real `.env` values; inspect variable names only.
- CORS origins come from `ALLOWED_HOSTS` plus `chrome-extension://<id>` for
  configured clients. Never widen them to `*`.

**Open security issues (unresolved: do not describe them as fixed)**

| ID | Issue | Status / how to verify |
|---|---|---|
| S1 | **Supabase grants and RLS.** Supabase's default privileges normally grant `anon`/`authenticated` access to new tables in `public`, which Supabase's REST API then exposes. Alembic creates every table there, and only `workspaces` has an RLS policy, which is documented as not yet applied. If those grants are present, anyone with the publishable key could read or modify `captures`, `extension_sessions`, `extension_refresh_tokens`, and others directly, bypassing the backend. The `/app` page relies on the `workspaces` policy alone. | **Unverified.** Check on a non-production database only: `has_table_privilege('authenticated', 'public.<table>', 'SELECT')` and `pg_class.relrowsecurity` for each table. Required fix (a separate, approved migration task): deny-by-default RLS or revoked grants on every `public` table, plus owner policies where browser access is intended. **Audit (disposable DB mimicking Supabase roles):** with default grants, `anon` can read and modify `tags` and every other table but `workspaces`. The backend role in `DATABASE_URL` must own the tables or have `BYPASSRLS` (the `workspaces` policy already blocks a plain role). A deny-by-default fix passed the full integration suite for both role kinds. Not applied anywhere. **The hosted project has not been audited (blocked on the owner):** run `docs/sql/supabase-security-audit.sql`; a tested but unapplied remediation is `docs/sql/proposed-rls-remediation.sql` (needs approval). New tables must also enable RLS. |
| S2 | **Extension token storage.** Tokens are in `chrome.storage.local`, which content scripts can read by default; the service worker restricts it with `setAccessLevel(TRUSTED_CONTEXTS)`. | **Verified (Chrome for Testing 159 only).** An isolated-world injected script gets "Access to storage is not allowed from this context", page JS has no `chrome.storage`, the worker and popup still work. If Chrome refuses, actions fail closed (unit-tested). Other Chrome versions untested. No content script is registered; keep it that way unless re-verified. |
| S3 | Rate limiting on `/extension/authorize`, `/deny`, `/token`, `/refresh`, `/logout`. | **Implemented and tested, per process only** (`core/rate_limit.py`, limits in `docs/auth-flow.md`). No shared store exists, so limits multiply with API instances and reset on restart; behind a proxy set `FORWARDED_ALLOW_IPS`. |
| S4 | `ALGORITHM` can be overridden through the environment. | Open; it should be pinned to `HS256` in code (separate task). |
| S5 | `/app` route protection is client-side only (no `middleware.ts`/`proxy.ts`). | By design for now. Data protection depends on S1 and on backend checks. |

## 13. Coding standards: simplicity, reusability, maintainability

**Core rule:** prefer clean, readable, simple, maintainable code over clever
or complicated code. Never trade readability for abstraction or theoretical
architectural purity. Choose the simplest solution that fits the existing
architecture.

**Before adding a function, component, hook, service or utility**
1. Search for existing functionality and reuse it if it fits. Existing
   building blocks:
   - Web: shadcn/ui in `src/components/ui`, `cn()`, `safeInternalPath` and the
     auth-navigation helpers, `createSupabaseBrowserClient()`.
   - Backend: `get_current_user`, `get_extension_principal`, `get_db`, the
     token helpers in `core/extension_tokens.py`.
2. Add a new abstraction only for a concrete reuse or clarity benefit that
   exists today. Similar-looking code does not automatically mean it should be
   shared.
3. Prefer the straightforward implementation, without unnecessary patterns,
   classes, wrappers, or indirection layers.

**SOLID, applied pragmatically**
- **Single responsibility:** each function, component, class and module does
  one clear thing.
- **Open/closed:** extend stable code (for example a new dependency, service
  function or endpoint) rather than rewriting it, within the requested scope.
- **Liskov substitution:** keep implementations compatible with their
  contracts (schemas, types, dependency return types).
- **Interface segregation:** keep types, props and interfaces small and
  specific.
- **Dependency inversion:** keep business rules in services, independent of
  HTTP and UI details, and inject collaborators through FastAPI `Depends`.
  Don't add interfaces with only one implementation unless they serve a real
  purpose (for example an external provider boundary, §17).
- Never force SOLID abstractions onto simple code.

**DRY with a single source of truth**
- Don't duplicate business rules, validation, queries, or auth logic. Reuse
  the existing dependency or service, or extract a shared one when a second
  real use appears.
- API contracts: backend Pydantic schemas are the source of truth.
  `packages/shared` TypeScript types mirror them for the JS apps (keep them in
  sync per §10). Don't redefine the same contract separately in the web app
  and the extension.
- Validation rules live where the contract lives: Pydantic on the backend, one
  typed helper per rule on the frontend.

**Frontend components**
- Compose small, focused components instead of building deeply nested
  conditional ones.
- Extract reusable stateful or business logic into hooks, placed according to
  §6.
- Keep presentation separate from data fetching and business logic.
- Keep props minimal, meaningful and strongly typed. Avoid prop drilling, and
  avoid "do-everything" generic components.
- Don't create components for trivial one-off markup unless it clearly helps
  readability.

**Backend**
- Handlers handle HTTP concerns only (§5).
- Business rules and queries live in services.
- Shared authentication and authorization go through dependencies (for
  example the scope dependency in §5), not copied checks.

**Readability and execution flow.** Another developer should be able to tell
quickly:
- what the code does and why;
- where the business logic lives;
- how data flows from request or UI to the database and back;
- what happens on errors.

To keep that true:
- Don't hide important behavior behind layers of indirection.
- Use descriptive names.
- Keep functions and components short, and use early returns instead of deep
  nesting.
- Handle errors intentionally and visibly (§5, §6).

**Maintainability**
- Work within the existing architecture (§4), and keep modules cohesive and
  loosely coupled.
- No new dependencies without approval (§10).
- Python: type hints everywhere (mypy runs on `src`).
- TypeScript: `strict` mode, no `any` without justification.
- Write meaningful tests for important behavior (§9).
- Remove dead code only when it is within the requested scope. Report other
  dead code instead of deleting it.
- Comment *why*, not *what*. Every hard-coded value (lifetimes, ports,
  versions, limits) gets a short reason.

**Good code** is easy to read, understand, test, modify, and (where it makes
sense) reuse. It is consistent with the existing architecture and free of
unnecessary duplication and complexity.

## 14. Git workflow restrictions

- Do not commit unless asked. Never push, open or merge a PR, force-push, or
  delete branches without explicit permission.
- Check `git status` first, and preserve unrelated or uncommitted user changes.
- Never commit `.env` files or secrets. Only `.env.example` files are tracked.
- If the current branch is `main`, create a branch before committing.

## 15. Development workflow and communication

1. Understand the request, then inspect the relevant code and docs.
2. Identify the actual problem and propose a solution, naming the affected
   files.
3. For substantial or risky changes (schema, auth, infra, dependencies), wait
   for approval before implementing.
4. Implement only the requested scope, with no unrelated refactors.
5. Run the relevant checks from §9 and review the full diff.
6. Report the files changed, the commands run with their real results, what
   was not verified, and any open issues.

**Naming and communication**
- Be concise, professional, and technically accurate.
- Describe the application by its purpose and functionality, not by its
  project name. Use neutral references such as "the application", "the
  current codebase", "the web application", "the backend service", "the
  browser extension", or "the current feature".
- This applies to responses, session summaries, task descriptions, and
  explanations. Focus on the problem, the implementation, the technical
  decisions, and the results.
- Keep the real name only where it is genuinely required: package names, paths,
  commands, identifiers, repository metadata, legal text, and product branding.
- Never invent an alternative identity, describe the application as another
  organization's product, or misstate its ownership, purpose, or
  implementation status.

## 16. Known limitations and decisions

- **Decisions:**
  - Supabase is the only database and identity provider; there is no bundled
    Postgres.
  - Extension sessions are separate from website sessions.
  - The backend validates website tokens through Supabase with the publishable
    key.
  - `alembic/` is the only migration directory.
  - The Next.js app uses standalone output for Docker.
- **Env var naming:**
  - The web application reads `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
  - The backend `Settings` defines `SECRET_KEY`, `EXTENSION_CLIENTS`,
    `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` (the last is
    currently unused).
  - Compare local `.env` names against `.env.example`.
- **Repository inconsistencies:**
  - Makefile target `frontend-dev` uses `cd web` (should be `apps/web`).
  - Makefile target `docker-dev` uses the legacy `infra/docker-compose.yml`.
  - The README mentions a `supabase/` directory that does not exist.
- Separate code tasks are needed for: the transaction-ownership fix (§5), a
  scope dependency (§5), `ApiClient` and shared-type alignment (§6, §10),
  service-worker tests (§9), and security issues S1–S4 (§12).

## 17. Future AI features (not implemented)

When AI capabilities are requested:
- Put provider access behind a small interface in a dedicated backend module
  (for example `services/ai/`), so business logic stays provider-agnostic.
- Keep keys in `Settings`, never in clients.
- Keep prompts and model configuration versioned in code, and make calls
  mockable in tests.
- Consider RAG over `captures`. Full-text `search_vector` already exists;
  vector search would need a new migration.
- Do not add LangChain, LangGraph, or similar frameworks unless the feature
  genuinely requires them.
