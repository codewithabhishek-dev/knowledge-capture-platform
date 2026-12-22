# API contract

The API root is `/api/v1`. JSON errors use FastAPI's `detail` field.

## Health

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Process health |
| `GET` | `/api/v1/health` | Versioned health check |
| `GET` | `/api/v1/health/ready` | Scaffold readiness response |

Interactive API documentation is available at `/api/v1/docs` and ReDoc at
`/api/v1/redoc`.

## Extension authorization

Website endpoints accept the current Supabase access token as a Bearer token.
The client ID and redirect URI must match `EXTENSION_CLIENTS` exactly.

### `POST /api/v1/extension/authorize`

Creates a short-lived, single-use authorization code after a logged-in user
approves extension access.

Request:

```json
{
  "client_id": "<chrome-extension-id>",
  "redirect_uri": "https://<chrome-extension-id>.chromiumapp.org/",
  "response_type": "code",
  "code_challenge": "<43-character-base64url-SHA256>",
  "code_challenge_method": "S256",
  "state": "<extension-generated-state>",
  "scope": "capture:read capture:write"
}
```

Response:

```json
{
  "authorization_code": "<one-time-code>",
  "redirect_url": "https://<chrome-extension-id>.chromiumapp.org/?code=...&state=..."
}
```

The response contains the raw code only so the website can redirect it to the
extension. Only the code's SHA-256 hash is stored.

### `POST /api/v1/extension/deny`

Returns a safe callback URL containing `error=access_denied` and the supplied
state. It requires a website Bearer token and an exact configured client and
callback.

Request fields: `client_id`, `redirect_uri`, and `state`.

### `POST /api/v1/extension/token`

Exchanges a valid authorization code and its original PKCE verifier for an
extension token pair. The code is atomically consumed.

Request:

```json
{
  "grant_type": "authorization_code",
  "code": "<one-time-code>",
  "code_verifier": "<original-pkce-verifier>",
  "client_id": "<chrome-extension-id>",
  "redirect_uri": "https://<chrome-extension-id>.chromiumapp.org/"
}
```

### `POST /api/v1/extension/refresh`

Rotates a refresh token and issues a new access token.

Request fields: `grant_type` (`refresh_token`), `refresh_token`, and
`client_id`.

### `POST /api/v1/extension/logout`

Revokes the extension session associated with the supplied refresh token.
Repeated logout calls are safe.

Request fields: `refresh_token` and `client_id`.

### Extension token response

Both exchange and refresh return:

```json
{
  "access_token": "<short-lived-jwt>",
  "token_type": "Bearer",
  "expires_in": 900,
  "refresh_token": "<opaque-rotating-token>",
  "refresh_expires_in": 2592000
}
```

### `GET /api/v1/extension/connection`

Website endpoint (Supabase bearer token). Answers `{"connected": true|false}`: whether the user
has an unrevoked, unexpired extension session. The website's "Connect Extension" tab uses it
(rechecked when the tab regains focus, and after a connect attempt). Website-initiated pairing reuses
`POST /extension/authorize` (the code is the pairing code: bound to the website user, single use, 120 s)
and `POST /extension/token`; no endpoint was added for it.

### `GET /api/v1/extension/session`

Protected extension endpoint. Requires the extension access token as a Bearer
token and an active database session. Returns `user_id`, `session_id`,
`client_id`, and granted `scope`.

This endpoint verifies the extension access flow.

### Rate limits

`/extension/authorize`, `/deny`, `/token`, `/refresh` and `/logout` answer `429` with a
`Retry-After` header (seconds) and `{"detail": "Too many requests. Try again later."}` when
a limit is exceeded; see `auth-flow.md` for the limits.

### Extension tokens on the capture, workspace and tag APIs

The extension saves into the same library as the website. These endpoints
accept either a Supabase website token or an extension access token (the
extension token must belong to an active, non-revoked session):

| Scope | Endpoints |
|---|---|
| `capture:read` | `GET` list/get for workspaces, tags and captures; `GET /captures/{id}/tags` |
| `capture:write` | `POST /captures`, `PUT /captures/{id}/tags` |

A missing scope is `403`. Everything else (`PATCH`/`DELETE` captures, deleting a
capture tag, any workspace or tag create/update/delete) accepts website tokens
only; an extension token gets `401`.

Extension captures use `capture_type: "selection"`, `content_format: "markdown"`
when the selected markup was converted (otherwise `"text"`, the selection exactly as selected), `title` (user-editable),
`content` (the reviewed selection, saved as reviewed and not re-structured), `source_url`,
`source_title` (the original page title), `source_favicon_url` (the page's declared icon,
else `<origin>/favicon.ico`, else `null`) and a `client_capture_id` UUID (a
repeat returns `200` with the original capture). The popup then sends
`PUT /captures/{id}/tags` with the complete tag set.

`POST /extension/sessions/revoke` requires a website Supabase bearer token. Website logout uses
this endpoint to revoke all of that user's active extension sessions and cancel unused extension
authorization codes before clearing the website session.

## Accounts

### `POST /api/v1/accounts/exists`

Public (no token). Used by the forgot-password page to tell an unregistered email to create an
account instead of sending a reset code. Reads Supabase's `auth.users`, so the `DATABASE_URL` role
must be allowed to read it (the default Supabase `postgres` role is).

Request: `{ "email": "ada@example.com" }` (1 to 254 characters, one `@`, no whitespace; extra
fields are rejected with 422). The lookup is case-insensitive. Response: `{ "exists": true | false }`.

Counts every Supabase account, including Google sign-ups. It reveals which addresses are
registered, so it is limited to 10 requests per minute per client address (`429` with
`Retry-After`, per process like the other limits).

## Workspaces

Website endpoints. Every request needs the current Supabase access token as a
Bearer token (missing or invalid: `401`). The owner is always the signed-in
user: the request body cannot set `owner_user_id`, `is_default` or `id` (any
unknown field is rejected with `422`). A workspace owned by another user
returns the same `404` as one that does not exist.

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| `POST` | `/api/v1/workspaces` | `201` workspace | `409` duplicate name, `422` |
| `GET` | `/api/v1/workspaces?limit=50&offset=0` | `200` list of workspaces; a user with none first gets a workspace named `Default` (`is_default: true`) | `422` |
| `GET` | `/api/v1/workspaces/{workspace_id}` | `200` workspace | `404`, `422` |
| `PATCH` | `/api/v1/workspaces/{workspace_id}` | `200` workspace | `404`, `409` duplicate name, `422` |
| `DELETE` | `/api/v1/workspaces/{workspace_id}` | `204` (promotes a new default if needed) | `404`, `409` workspace has captures |

Create body: `name` (1–150 characters after trimming whitespace) and optional
`description` (up to 2000 characters). Names are unique per user, ignoring case.

Update body: any subset of `name` and `description`. Omitted fields are left
unchanged; `"description": null` clears the description; `"name": null` is
rejected.

List: newest first. `limit` is 1–100 (default 50) and `offset` is 0 or more.

### Default workspace

`is_default` is read-only; clients cannot set it on create or update. Each user
has at most one default workspace, enforced by the `uq_workspaces_one_default`
partial unique index.

| Action | Effect on the default |
| --- | --- |
| Create while the user has no default (normally their first workspace) | The new workspace becomes the default |
| Create while a default exists | Created with `is_default: false`; the default is unchanged |
| Delete a non-default workspace | The default is unchanged |
| Delete the default while other workspaces exist | The oldest remaining workspace (earliest `created_at`, then lowest `id`) becomes the default, in the same transaction |
| Delete the only workspace | Allowed; the user has no workspace until they create one, which becomes the default |

### Deleting workspaces with captures

Deleting a workspace that still has live (not deleted) captures is rejected with
`409` and changes nothing: live captures are never deleted implicitly, and no
other workspace is promoted. Captures already deleted by the user (soft-deleted)
do not count: deleting the workspace permanently removes them, with their tag
links, in the same transaction.

Creates and deletes for the same user are serialized, so concurrent requests
cannot produce two defaults or leave a user with workspaces but no default.
Users whose workspaces predate the default rule may have no default; their
existing workspaces are not promoted, and their next new workspace becomes the
default.

Workspace response:

```json
{
  "id": "<uuid>",
  "owner_user_id": "<uuid>",
  "name": "Reading list",
  "description": "Articles to read",
  "is_default": false,
  "created_at": "2026-12-01T15:30:48.633000Z",
  "updated_at": "2026-12-01T15:30:48.633000Z"
}
```

## Captures

Website endpoints. Every request needs the current Supabase access token as a
Bearer token (missing or invalid: `401`). The owner is always the signed-in
user: bodies cannot set `user_id`, `extension_session_id`, `id`, `deleted_at`
or the derived URL columns (any unknown field is rejected with `422`).
`extension_session_id` is `null` for website captures and holds the saving
session's id for captures created with an extension token (an audit trail; it is
cleared if the session row is ever deleted, and revoking a session keeps the
capture). A capture or workspace owned by another user, a missing one, and
(for captures) a soft-deleted one all return the same `404`.

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| `POST` | `/api/v1/captures` | `201` capture; `200` existing capture when `client_capture_id` was already used | `404` workspace, `409` key belongs to a deleted capture, `422` |
| `GET` | `/api/v1/captures` (search, filters, sorting and paging: see below) | `200` list of captures | `404` workspace or tag, `422` |
| `GET` | `/api/v1/captures/{capture_id}` | `200` capture | `404`, `422` |
| `PATCH` | `/api/v1/captures/{capture_id}` | `200` capture | `404` capture or target workspace, `422` |
| `DELETE` | `/api/v1/captures/{capture_id}` | `204` (soft delete) | `404` (including a repeated delete) |

Create body:

| Field | Rules |
| --- | --- |
| `workspace_id` | Required; must be a workspace of the signed-in user |
| `title` | Required, 1–500 characters after trimming |
| `content` | Required, 1–1,000,000 characters |
| `capture_type` | `page` (default), `selection` or `note` |
| `content_format` | `text` (default), `markdown` or `html` |
| `source_url` | Absolute `http`/`https` URL, up to 2048 characters. Required for `page` and `selection`; optional for `note` |
| `source_title` | Optional, up to 500 characters |
| `source_favicon_url` | Optional absolute `http`/`https` URL, up to 2048 characters, no credentials (`javascript:`, `data:`, `file:` and relative URLs are `422`). Only stored and returned; the server never fetches it |
| `client_capture_id` | Optional UUID idempotency key |
| `captured_at` | Optional timezone-aware timestamp; defaults to the server time |

The server derives `source_domain` (lowercased host) and an internal
normalized URL (lowercased scheme and host, no fragment) from `source_url`.

Update body: any subset of `workspace_id`, `capture_type`, `content_format`,
`title`, `content`, `source_url`, `source_title`, `source_favicon_url` and
`is_favorite` (boolean, the heart on the website). Omitted
fields are unchanged; `source_url`, `source_title` and `source_favicon_url` accept
`null` to clear them. Changing `source_url` without sending `source_favicon_url`
clears the stored icon (it belonged to the old page); the
other fields reject `null`. A request that only sets `is_favorite` does not change
`updated_at`. The result must still satisfy the `source_url`
rule for its `capture_type`, otherwise `422` and nothing changes. A new
`workspace_id` must belong to the signed-in user (`404` otherwise).

### Search, filters, sorting and paging

`GET /api/v1/captures` is both the list and the search endpoint. All parameters
are optional and every one that is given must match (AND). Soft-deleted captures
are never returned, and only the signed-in user's captures are ever searched.
Unknown query parameters (for example `user_id`) are rejected with `422`.

| Parameter | Rules |
| --- | --- |
| `q` | Full-text search over `title` (weighted higher) and `content`, up to 200 characters. Blank or whitespace-only `q` is the same as no search. NUL characters are `422` |
| `workspace_id` | UUID of one of the user's workspaces (`404` otherwise) |
| `tag_ids` | Repeat the parameter: `tag_ids=<uuid>&tag_ids=<uuid>`. At most 10 different ids (a repeated id counts once and is applied once). Every id must be one of the user's tags (`404` if any is unknown or foreign, with the same body as a missing tag) |
| `capture_type` | `page`, `selection` or `note` |
| `content_format` | `text`, `markdown` or `html` |
| `is_favorite` | `true` lists only favorites, `false` only the others; omit for all |
| `created_from`, `created_to` | Timezone-aware timestamps, both ends inclusive. Encode a `+` offset as `%2B` or use `Z`. `*_from` after `*_to` is `422` |
| `updated_from`, `updated_to` | Same rules, on `updated_at` |
| `sort` | `created_desc` (default, newest first), `created_asc` (oldest first), `updated_desc` (recently updated first), or `relevance` (best text match first; requires `q`, otherwise `422`) |
| `limit` | 1–100, default 50 |
| `offset` | 0 or more, default 0 |

**Tag semantics: AND.** `tag_ids=A&tag_ids=B` returns captures that carry both
tags. This matches how all other filters combine (each one narrows the result)
and lets a client drill down by adding tags. To get "any of" results, request
each tag separately. Repeating an id counts once.

**Search semantics.** The text is parsed with PostgreSQL
`websearch_to_tsquery('english', q)` and matched against the indexed
`search_vector`, so it never fails on user input:

- Words are stemmed and case is ignored (`run` finds `Running`). All words must
  match (`python fastapi` finds captures containing both).
- `"quoted text"` matches the phrase, `-word` excludes a word, and `or`
  between words matches either.
- Other punctuation is ignored. Text made only of English stop words (for
  example `the`) or only of punctuation matches nothing and returns `[]`.
- Matching is whole (stemmed) words, not substrings or prefixes.

**Ordering.** Every sort ends with `id` as a tie-breaker, so equal timestamps
(and equal relevance) give a stable order and pages never overlap or skip rows.
`relevance` ranks by text match, then newest first. Paging (`limit`/`offset`)
applies after search and filters.

Example: `GET /api/v1/captures?q=FastAPI&workspace_id=<uuid>&tag_ids=<uuid>&capture_type=selection&created_from=2026-01-01T00:00:00Z&sort=relevance`
returns the user's selection captures in that workspace that carry that tag,
were created on or after 1 January 2026, and match `FastAPI`, best match first.
Each item is a capture (see below) plus `tags`: the capture's tags (same shape and order as
`GET /captures/{id}/tags`), fetched in one extra query for the whole page.

### `GET /api/v1/captures/summary`

Website-only (extension tokens get 401). Counts the user's live captures for the dashboard:
`{ "total": 12, "created_since": 3, "by_workspace": [{ "workspace_id": "…", "count": 9 }] }`.
`since` (timezone-aware datetime, optional) sets the moment `created_since` counts from; without
it `created_since` is 0. Workspaces with no captures are omitted.

### Idempotency

`client_capture_id` is unique per user (index `uq_captures_user_client_id`).
Repeating a create with the same key returns the original capture with `200`
and writes nothing; the rest of the repeated body is ignored. Concurrent
duplicates are resolved by the database, so exactly one row is created. Another
user may use the same key. A key whose capture was soft-deleted returns `409`;
use a new key. Requests without a key are never deduplicated.

### Soft deletion

`DELETE` sets `deleted_at` and keeps the row. Deleted captures disappear from
list, get and update. A workspace that only holds soft-deleted captures can be
deleted; those rows are then permanently removed (see Workspaces).

Capture response (tags are not included; read them with `GET /api/v1/captures/{capture_id}/tags`):

```json
{
  "id": "<uuid>",
  "workspace_id": "<uuid>",
  "client_capture_id": "<uuid or null>",
  "capture_type": "page",
  "content_format": "text",
  "title": "Example",
  "content": "Saved text",
  "source_url": "https://example.com/a",
  "source_domain": "example.com",
  "source_title": "Example page",
  "source_favicon_url": "https://example.com/favicon.ico",
  "is_favorite": false,
  "captured_at": "2026-12-01T15:30:48.633000Z",
  "created_at": "2026-12-01T15:30:48.633000Z",
  "updated_at": "2026-12-01T15:30:48.633000Z"
}
```

## Tags

Website endpoints. Every request needs the current Supabase access token as a
Bearer token (missing or invalid: `401`). The owner is always the signed-in
user: bodies cannot set `user_id` or `id` (any unknown field is rejected with
`422`). A tag owned by another user returns the same `404` as one that does not
exist.

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| `POST` | `/api/v1/tags` | `201` tag | `409` duplicate name, `422` |
| `GET` | `/api/v1/tags?limit=50&offset=0` | `200` list of tags | `422` |
| `GET` | `/api/v1/tags/{tag_id}` | `200` tag | `404`, `422` |
| `PATCH` | `/api/v1/tags/{tag_id}` | `200` tag | `404`, `409` duplicate name, `422` |
| `DELETE` | `/api/v1/tags/{tag_id}` | `204` | `404` (including a repeated delete) |

Create body: `name`. Update body: `name` and/or `is_favorite` (boolean). Only
the fields sent change; `null` is rejected with `422`. `is_favorite` stars a
tag (default `false` on create); it does not change the list order, clients
pin favourites themselves. `name` is 1–100 characters after trimming whitespace.
Control characters (including newlines, tabs and NUL) are rejected with `422`.
Names are unique per user, ignoring case (`uq_tags_user_name_ci`); the
database decides, so concurrent duplicates yield one tag and `409`s. The
stored name keeps the case the client sent. An empty update body changes
nothing.

List: alphabetical, ignoring case (then `id`). `limit` is 1–100 (default 50),
`offset` is 0 or more.

Deleting a tag removes its links to captures (`ON DELETE CASCADE` on
`capture_tags`); the captures themselves are kept.

Tag response:

```json
{
  "id": "<uuid>",
  "name": "Reading",
  "is_favorite": false,
  "created_at": "2026-12-01T15:30:48.633000Z"
}
```

## Capture tags

Same authentication and `404` rules as above. The capture must belong to the
signed-in user and not be soft-deleted, and every tag must belong to the same
user. Otherwise the answer is `404`, whether the id is missing or foreign.

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| `GET` | `/api/v1/captures/{capture_id}/tags` | `200` list of tags | `404`, `422` |
| `PUT` | `/api/v1/captures/{capture_id}/tags` | `200` the resulting list of tags | `404` capture or any tag, `422` |
| `DELETE` | `/api/v1/captures/{capture_id}/tags/{tag_id}` | `204` | `404` (including a link that is already gone) |

`PUT` **replaces the complete tag set**. Body: `{"tag_ids": ["<uuid>", ...]}`,
at most 50 ids. Tags not listed are detached, listed tags that are not yet
attached are attached, and an empty list detaches all of them. Repeating the
same request changes nothing and returns the same result; duplicate ids in one
request count once. If any id is unknown or belongs to another user the whole
request fails with `404` and nothing changes. There is no separate "attach one"
endpoint: use `PUT` with the full set, or `DELETE` to detach a single tag.

`DELETE` removes only the one link; the capture and the tag are kept. Detaching
a tag that is not attached returns `404`, like deleting a capture twice.

Lists are ordered alphabetically by name, ignoring case. Concurrent requests
on the same capture are serialized by a row lock on the capture. The composite
foreign keys on `capture_tags` guarantee a capture and a tag of different
owners can never be linked, even if a query were wrong.

## Capture favicons

`captures.source_favicon_url` (nullable `text`, Alembic `0001baseline`, CHECK `^https?://`) holds the
icon URL a client reported. Captures saved earlier, notes, and website-created captures have `null`.
The website then shows `<source origin>/favicon.ico` (`displayFaviconUrl` in `packages/shared`), and a
globe icon when that cannot load. Apply the migration before deploying a build that sends the field.

## Favorite captures

`captures.is_favorite` (`boolean NOT NULL DEFAULT false`, Alembic `0001baseline`) is set with
`PATCH /api/v1/captures/{id}` `{"is_favorite": true}` (website tokens only) and read from every capture
response. `GET /api/v1/captures?is_favorite=true` backs the website's Favorites page. Apply the
migration before deploying a build that sends or reads the field.
