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

## Website session refresh

Supabase rotates the refresh token on every refresh, and presenting an already-used one (after a
10 s grace period) revokes the whole session. The access token then still looks valid in the
browser, but the backend gets `403 session_not_found` from Supabase and answers 401. To keep a
single refresher:

- **The browser client is the only place that refreshes.** `createBrowserClient` renews the token
  about 90 s before expiry and coordinates between tabs. `apiRequest` refreshes once after a 401,
  first checking whether another caller already obtained a newer token, and parallel 401s share one
  refresh.
- **`proxy.ts` never refreshes and never writes cookies.** `lib/supabase/proxy-session.ts` reads the
  `sb-<project>-auth-token` cookie and verifies the access token's signature with the project's
  public keys (`getClaims(jwt, { allowExpired: true })`). Status `valid` is the normal case.
  `expired` (properly signed, refresh token present) lets a protected page load so the browser can
  restore the session; guest pages (`/`, `/auth/login`, `/auth/register`) treat it as signed out,
  so a revoked session cannot redirect back and forth. A forged token fails the signature check.
- Projects that still sign with a shared secret (HS256) make `getClaims` ask Supabase's `/user`
  instead, which refuses an expired token; the proxy then treats it as signed out.
- **Backend logs** (`knowledge_capture.core.security`): every Supabase rejection logs
  `reason` (`expired`, `session_not_found`, `user_not_found`, `malformed`, or Supabase's code),
  `status` and `code`, never the token. Tokens that are not JWT-shaped, or that carry the extension
  audience, are refused locally with `reason=malformed` / `reason=extension_token` and are not sent to
  Supabase.

To diagnose a "session expired" report, look for `reason=session_not_found` (session ended at
Supabase: refresh-token reuse, session limits, sign-out elsewhere) versus `reason=expired` (a
browser that did not refresh) in the backend logs, and `refresh_token_already_used` in Supabase's
Auth logs.

## Password recovery (emailed one-time code)

Three pages, using Supabase Auth directly except for one backend lookup in step 1:

1. `/auth/forgot-password`: first `POST /api/v1/accounts/exists` (see `docs/api-contract.md`). If no
   account uses the email, the page says so and links to `/auth/register`; no code is sent. If one
   does, `resetPasswordForEmail(email)` sends the code. (Supabase itself answers success for unknown
   addresses, so it cannot tell the page.) **Trade-off:** this reveals which addresses are
   registered. The endpoint is public and limited to 10 requests per minute per client address.
2. `/auth/verify-reset-otp`: `verifyOtp({ email, token, type: "recovery" })` creates the recovery
   session. Resend has a 60 s cooldown. Only the email and the send time are kept, in `sessionStorage`.
3. `/auth/reset-password`: requires a session whose authentication method is `otp` (a bare visit or a
   normal password session is sent back to step 1), then calls `updateUser({ password })` and goes to `/app`.

Dashboard configuration (not in code): the **Reset Password** email template must render `{{ .Token }}`
(see `docs/email-templates/recovery.html`), and the OTP length must be 8 (Auth > Providers > Email).
The expiry shown to users is deliberately generic: set the real value under Auth > Providers > Email
("Email OTP Expiration") and, if wanted, state it in the template.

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

## What an extension token may do

Scopes are fixed at authorization (`capture:read`, `capture:write`) and checked on
every request by `scoped_user(scope)` (`api/dependencies.py`), after confirming the
session row is active (not revoked, not expired).

| Allowed with an extension token | Needs |
|---|---|
| List/read workspaces, tags, captures; read a capture's tags | `capture:read` |
| Create a capture; replace a capture's tags | `capture:write` |

Everything else (edit or delete captures, remove a single capture tag, create,
rename or delete workspaces and tags, the extension authorization endpoints) accepts
only a Supabase website token. An extension token sent there gets `401`, because the
website-token check does not recognise it (a missing scope on an allowed endpoint is
`403`). Every query is filtered by the token's user, so another user's data answers
`404`. Captures saved with an extension token store the session in
`captures.extension_session_id`; revoking the session keeps the captures.

`scoped_user` ends the read-only transaction its session lookup started
(`db.rollback()`) before the service opens its own `db.begin()`. Nothing has been
written on that session at that point, so no work is lost.

## Rate limiting

In-process sliding windows (`core/rate_limit.py`); a limited request gets `429` with
`Retry-After` (seconds) and the fixed body `{"detail": "Too many requests. Try again later."}`.
Rejected requests are not recorded, so nobody is locked out longer than the window.

| Endpoint | Limit per minute | Keyed by | Reason |
|---|---|---|---|
| `POST /extension/authorize` | 10 and 60 | signed-in user; client address | consent is a human action; the address limit stops floods of bad tokens before they cost a Supabase call |
| `POST /extension/deny` | 60 | client address | cheap, but unauthenticated-floodable |
| `POST /extension/token` | 10 | client address | one exchange per connect, plus retries |
| `POST /extension/refresh` | 30 | client address | about one per 15 minutes per install; generous for shared addresses |
| `POST /extension/logout` | 10 | client address | rare |

**Limitation:** there is no Redis or shared store in this project, so state is per API
process (N instances means roughly N times the limits) and resets on restart. Behind a
reverse proxy uvicorn must trust the proxy (`FORWARDED_ALLOW_IPS`), or all users share the
proxy's address. The extension treats `429` as "wait and retry": refresh keeps the tokens,
and a rate-limited logout keeps them too instead of pretending to have revoked the session.

## Token storage

- Access and refresh tokens are in `chrome.storage.local`. The service worker calls
  `setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" })` on `local` and `session`
  storage at every start, and every action waits for it. If Chrome refuses, actions
  fail with a generic error and no token is used (fail closed).
- **Verified** in Google Chrome for Testing 159 (Manifest V3): a script injected
  into a page in the extension's isolated world (a content-script context) gets
  "Access to storage is not allowed from this context." for both areas, page
  JavaScript has no `chrome.storage` at all, and the service worker and popup can
  still read their own storage. Other Chrome versions were not tested
  (`setAccessLevel` needs Chrome 102+).
- **Firefox** has no `setAccessLevel`. The storage adapter (`background/storage-access.ts`)
  calls it wherever it exists and fails closed everywhere else, with one exception: a build
  whose manifest declares a Firefox add-on id (`browser_specific_settings.gecko`) and no
  content scripts may continue without it. That is acceptable because Firefox keeps extension
  storage private to the extension (web pages cannot read it) and the Firefox build refuses to
  build at all if a content script is declared. The Chrome build never takes this path. This
  Firefox isolation is reasoned from Firefox's documented behaviour; it was not tested in a real Firefox.
- The popup is a trusted context, so it *can* read the stored tokens. By design it
  does not: it only sends messages to the service worker, which rejects messages
  that do not come from an extension page (`isTrustedExtensionPage`).
- No content script is registered. The selection is read on demand with
  `chrome.scripting.executeScript` under `activeTab`; the injected function touches
  only `window.getSelection()`, the page title and the address.
- Nothing logs tokens: the backend configures no logging, and the extension never
  writes tokens to the console.

## What the tests prove

`backend/tests/integration/test_extension_auth_flow.py` runs the lifecycle on real
PostgreSQL (only the Supabase sign-in lookup is replaced):

- a code works once; an expired code, a wrong verifier, a different client or a
  different redirect are rejected, and a rejected attempt does not burn the code;
- state is echoed unchanged in the redirect (the extension checks it, see
  `pkce.test.ts`/`auth.test.ts`); codes and refresh tokens are stored only as
  SHA-256 hashes;
- an expired access token is rejected and a refresh issues a working one; reusing a
  refresh token revokes the whole session (`refresh_token_replay`) so old and new
  tokens stop working; logout, a wrong-client logout, and an expired session behave
  as described above.

Rate limiting is tested in `tests/test_rate_limit.py` (within the limit, over it, the
`Retry-After` value, independent clients and endpoints, 40 concurrent requests letting exactly 10
through, recovery after the window). Not covered by an automated test: real Supabase sign-in
(every browser run so far used a stub Supabase; see `real-auth-test-checklist.md`).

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
   random `SECRET_KEY` in `backend/.env`. Under Docker Compose that file is the only
   one the `api` container receives, and the name must be exactly `SECRET_KEY`
   (`EXTENSION_JWT_SECRET` is not read). If it is missing, `/extension/token` returns
   `503` and the API logs a line naming `SECRET_KEY`; recreate the container after
   fixing the file (`docker compose up -d api`).
4. Load the extension unpacked in Chrome and copy its generated extension ID.
   Configure that ID and its exact Chrome Identity callback in the backend:

   ```env
   EXTENSION_CLIENTS={"<extension-id>":"https://<extension-id>.chromiumapp.org/"}
   ```

   For a **Firefox** build, register the add-on id and the redirect Firefox derives from it
   (`https://<hash>.extensions.allizom.org/`, a single label under that host). Read the exact
   value from the `redirect_uri` query parameter on the consent page, never guess it:

   ```env
   EXTENSION_CLIENTS={"<chrome-id>":"https://<chrome-id>.chromiumapp.org/","<addon-id>":"https://<hash>.extensions.allizom.org/"}
   ```

   The backend still requires an exact match with the allow-list entry, `https`, no query or
   user info, and the redirect host that belongs to the kind of id (Chrome: `<id>.chromiumapp.org`,
   Firefox: one label under `extensions.allizom.org`). A Firefox id can never use a Chrome host or
   the reverse. CORS gets `chrome-extension://<id>` for Chrome-shaped ids only. A Firefox extension
   origin is `moz-extension://<random-uuid>`, which cannot be derived from the id; extension pages
   with host permission are not subject to CORS, so normally nothing is needed. If it is, list the
   exact origin in `EXTENSION_ORIGINS` (a JSON list; wildcards are rejected at startup).
   Firefox connects only from the popup (no `externally_connectable`).

5. Add the website `/auth/callback` URL to the Supabase Auth redirect allowlist.
6. In Supabase Dashboard, open Authentication > Providers > Email and disable
   **Confirm email**. This project creates an authenticated session immediately
   after registration.

The only migration is the squashed baseline `0001baseline`, which creates the whole
schema. It includes the authorization-code constraints and the workspace RLS policy
(on the `workspaces` table). It makes deleting a user cascade to all of
their rows, makes deleting an extension session clear only
`captures.extension_session_id` (PostgreSQL 15+), and adds CHECK constraints
for `captures.content_format` and `captures.capture_type`. Review and approve
migrations before applying them with
`uv run alembic upgrade head` from `backend/`.

The extension session endpoint is `GET /api/v1/extension/session`. The same
access token also works on the capture, workspace and tag endpoints within the
limits in [What an extension token may do](#what-an-extension-token-may-do).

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
3. Run the full hosted audit (below). It has **not** been run against the hosted
   project, so hosted RLS and grants remain **unverified** (blocked on you).
4. If any table is readable by `anon`/`authenticated`, approve and apply a
   migration that enables RLS and revokes `anon`/`authenticated` grants on it
   (it must tolerate roles that do not exist in CI's stub database).


### Hosted audit: what to run and what to send back

1. Open the hosted project's Supabase SQL Editor and run **all of**
   [`docs/sql/supabase-security-audit.sql`](sql/supabase-security-audit.sql). It is one
   `SELECT` (read-only; verified by running it in a `default_transaction_read_only` session)
   that returns one JSON document of catalog metadata: no rows, passwords, keys or tokens.
2. Send back that JSON. If you can, run it a second time over the `DATABASE_URL` connection
   the backend uses, so the `current_user` section names the backend's role.
3. Also tell me whether `public` is listed under Exposed schemas in Project Settings > API.

What it checks: for every table in `public` (application tables flagged) the owner, whether
RLS is enabled/forced, and which of SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER
`anon`, `authenticated` and `service_role` hold (table or column level); policies; default
privileges for new tables; role flags (`bypassrls`, superuser) and memberships; schema
privileges; `SECURITY DEFINER`/executable functions; foreign keys to `auth.users`; Realtime
publications; the applied migration version.

### Proposed remediation (not applied; requires your approval)

[`docs/sql/proposed-rls-remediation.sql`](sql/proposed-rls-remediation.sql) is deliberately
outside `alembic/versions`. For every application table it enables RLS, revokes all
privileges from `anon` and `authenticated`, and stops future tables from being granted to
them. This is safe for the application because the website uses Supabase only for Auth and
never queries tables, and the extension only calls FastAPI. It keeps the dormant
`workspaces_owner_access` policy and does not touch `service_role`.

Tested only on disposable local databases that mimic Supabase's roles and default grants:

| Scenario | Result |
|---|---|
| Backend role owns the tables (script run by the owner) | applied; 351 backend tests pass |
| Backend role is non-owner with `BYPASSRLS` (script run by the owner) | applied; 351 tests pass |
| Backend role is a plain non-owner | the script **aborts** and changes nothing; the same role on an already-remediated database fails 28 tests, which is the lockout the guard prevents |
| `backend_role` placeholder left unedited | aborts |
| After applying | `anon` and `authenticated` hold no privilege on any application table |

Effects to review before approving: browser roles lose all direct table access; the backend
role named in the script must be an owner or `BYPASSRLS` (check with the audit); every future
table must also `ENABLE ROW LEVEL SECURITY`; ENABLE RLS needs table ownership, so run it as the
owner (`postgres` in the SQL Editor), not as a bypass-only role. Do not run it until the hosted
audit is reviewed.
