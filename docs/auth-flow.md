# Authentication flow

This document explains how sign-in works for the website and how a Chrome
extension connects to the same account.

## The short version

- **Supabase Auth** signs users in to the website and manages email/password
  accounts and browser sessions.
- **Next.js** shows the login, registration, and extension approval pages. Its
  Proxy validates the Supabase session for protected routes and redirects
  authenticated users away from public entry pages.
- **FastAPI** checks website sign-in tokens and manages separate extension
  sessions.
- **The extension service worker** securely connects the extension and stores
  its own tokens. The popup and content scripts never receive those tokens.

The website and extension have separate sessions. Signing out of the website
does not sign the extension out.

## Website routes and sessions

The browser Supabase client from `@supabase/ssr` stores the website session in
Supabase-managed cookies. The Next.js Proxy uses a request-scoped server client
and verified claims to refresh and validate those cookies. It redirects
unauthenticated requests for `/app` and `/auth/extension` to sign-in, and sends
authenticated visitors from `/`, `/auth/login`, and `/auth/register` to `/app`
or a validated local `next` path.

The shared client route guard repeats the public-page redirect when navigating
through browser history, where a previously rendered page may be restored from
the client router cache. Signing out uses Supabase's `signOut()` to clear its
session, then replaces the current route with `/`.

The `/app` page opts out of instant-navigation validation because its client
layout intentionally withholds page content until the browser session is
restored.

These are frontend route guards, not the authorization boundary for data.
Backend endpoints still validate the user, and browser database access depends
on the applicable Supabase RLS policies. The workspace RLS migration remains
unapplied as noted below.

## How the extension connects

```mermaid
sequenceDiagram
    participant E as Chrome extension
    participant W as Website
    participant U as User
    participant S as Supabase Auth
    participant A as FastAPI
    participant D as PostgreSQL

    E->>W: Open connection request with PKCE challenge and state
    W->>S: Ask user to sign in if needed
    S-->>W: Website session
    W->>U: Ask to approve or deny access
    W->>A: Send website access token and approved request
    A->>S: Verify the user token
    A->>D: Save one-time code hash
    A-->>E: Return one-time code through Chrome callback
    E->>A: Exchange code and PKCE verifier
    A->>D: Verify and consume code; create extension session
    A-->>E: Return short-lived access token and refresh token
```

1. The extension creates a one-time secret (the **PKCE verifier**) and a
   random **state** value. It keeps them temporarily in Chrome session storage.
2. Chrome opens the website's extension approval page. The page sends the user
   to sign in first if there is no active website session.
3. The user approves or denies the connection. On approval, the website sends
   the user's Supabase access token and the request details to FastAPI.
4. FastAPI verifies the user, checks that this extension and callback are
   configured, and creates a short-lived one-time code. Only a hash of that
   code is saved in the database.
5. Chrome returns the code to the extension. The extension checks the returned
   state and sends the code plus its PKCE verifier to FastAPI.
6. FastAPI verifies the code and verifier, consumes the code once, and creates
   an extension session. It returns an access token and a refresh token.
7. The service worker stores those tokens in trusted extension storage. It
   refreshes them when needed and can revoke the session when the user
   disconnects.

If access is denied, FastAPI returns an `access_denied` result and no extension
session is created.

## What happens on later requests

- The extension sends its access token to protected FastAPI endpoints.
- Access tokens last 15 minutes. FastAPI also checks that the associated
  extension session is still active, so revocation takes effect immediately.
- Refresh tokens last up to 30 days and rotate when used. Reusing an old
  refresh token revokes that extension session.
- Disconnecting calls the logout endpoint, revokes the session, and clears the
  extension's local tokens.

## Safety checks in plain language

- PKCE proves that the extension exchanging the one-time code is the same one
  that started the connection.
- The state value ties Chrome's callback to the request the extension started.
- FastAPI accepts callbacks only for configured extension IDs. It does not
  redirect to an arbitrary URL supplied by a request.
- Authorization codes and refresh tokens are random; the database stores only
  their SHA-256 hashes.
- Website Supabase refresh tokens are never sent to the extension.
- Website redirects accept only local paths, which prevents sign-in links from
  sending users to an unrelated site.
- PostgreSQL row-level security limits workspace rows to their owner. The
  workspace RLS migration has been added but **has not been applied**.
- Every other `public` table (including `tags` and `capture_tags`) has no RLS.
  See [Database grants and RLS (open issue S1)](#database-grants-and-rls-open-issue-s1).

## Local development setup

1. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and
   `NEXT_PUBLIC_API_URL` in `apps/web/.env.local`.
2. Set `VITE_WEB_APP_URL` and `VITE_API_URL` in `apps/extension/.env`.
3. Set `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and a strong
   random `SECRET_KEY` in `backend/.env`.
4. Load the extension unpacked in Chrome and copy its generated extension ID.
   Configure that ID and its exact Chrome Identity callback in the backend:

   ```env
   EXTENSION_CLIENTS={"<extension-id>":"https://<extension-id>.chromiumapp.org/"}
   ```

5. Add the website `/auth/callback` URL to the Supabase Auth redirect allowlist.
6. In Supabase Dashboard, open Authentication > Providers > Email and disable
   **Confirm email**. This project creates an authenticated session immediately
   after registration.

The schema migration is `1c6d3a791a61`. The authorization-code constraint
migration is `8cf352481eb7`. Workspace RLS is `b1962f7d4a31` and applies to the
`workspaces` table. `f82db8d8e6b3` makes deleting a user cascade to all of
their rows, makes deleting an extension session clear only
`captures.extension_session_id` (PostgreSQL 15+), and adds CHECK constraints
for `captures.content_format` and `captures.capture_type`. Review and approve
migrations before applying them with
`uv run alembic upgrade head` from `backend/`.

The extension session endpoint is `GET /api/v1/extension/session`. Capture
creation endpoints are not implemented yet.

## Main implementation files

- Website login and registration: `apps/web/src/app/(auth)/auth/`
- Extension approval and denial: `apps/web/src/app/(auth)/auth/extension/`
- Supabase callback: `apps/web/src/app/auth/callback/`
- Extension OAuth and token storage: `apps/extension/src/background/`
- FastAPI extension auth endpoints: `backend/src/knowledge_capture/api/v1/endpoints/extension_auth.py`
- FastAPI auth logic: `backend/src/knowledge_capture/services/extension_auth.py`

## Database grants and RLS (open issue S1)

**Status: unresolved and unverified against the hosted database.** Nothing here
has been applied to Supabase.

What is established (checked on a disposable PostgreSQL that mimics Supabase's
`anon`/`authenticated`/`service_role` roles and its default grants on new
`public` tables):

- If those default grants exist, `anon` and `authenticated` can read and write
  every table except `workspaces` through Supabase's REST API, bypassing the
  backend: `tags`, `capture_tags`, `captures`, `users`, `extension_sessions`,
  `extension_refresh_tokens` and `extension_authorization_codes`. Only
  `workspaces` has RLS and a policy.
- The backend does not use the service-role API key for the database. It
  connects as whatever PostgreSQL role is in `DATABASE_URL`. That role must own
  the tables or have `BYPASSRLS`: with the current schema a plain role is
  already blocked by the `workspaces` policy, which only names `authenticated`.
- Deny-by-default (RLS enabled on every table, `REVOKE ALL ... FROM anon,
  authenticated`, keeping `SELECT` on `workspaces` for `authenticated`) was
  tested on a copy: the whole integration suite passes when the backend role
  owns the tables or has `BYPASSRLS`, and the browser roles lose all access.

Manual steps before relying on browser-facing RLS (run against a non-production
project first):

1. Find the backend role: `SELECT current_user, rolbypassrls FROM pg_roles
   WHERE rolname = current_user;` using the `DATABASE_URL` connection, and
   confirm it owns the tables (`SELECT tablename, tableowner FROM pg_tables
   WHERE schemaname = 'public';`).
2. Check exposure: `SELECT c.relname, c.relrowsecurity,
   has_table_privilege('anon', c.oid, 'SELECT') AS anon_select,
   has_table_privilege('authenticated', c.oid, 'SELECT') AS auth_select FROM
   pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind =
   'r';`
3. If any table other than `workspaces` is readable, approve and apply a
   migration that enables RLS and revokes `anon`/`authenticated` grants on it
   (it must tolerate roles that do not exist in CI's stub database).

