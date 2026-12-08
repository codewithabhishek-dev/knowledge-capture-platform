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

### `GET /api/v1/extension/session`

Protected extension endpoint. Requires the extension access token as a Bearer
token and an active database session. Returns `user_id`, `session_id`,
`client_id`, and granted `scope`.

This endpoint verifies the extension access flow. Capture creation endpoints
are not implemented yet.

## Workspaces

Website endpoints. Every request needs the current Supabase access token as a
Bearer token (missing or invalid: `401`). The owner is always the signed-in
user: the request body cannot set `owner_user_id`, `is_default` or `id` (any
unknown field is rejected with `422`). A workspace owned by another user
returns the same `404` as one that does not exist.

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| `POST` | `/api/v1/workspaces` | `201` workspace | `409` duplicate name, `422` |
| `GET` | `/api/v1/workspaces?limit=50&offset=0` | `200` list of workspaces | `422` |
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

Deleting a workspace that still has captures, including soft-deleted ones, is
rejected with `409` and changes nothing: captures are never deleted implicitly,
and no other workspace is promoted.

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
`extension_session_id` is always `null` for captures saved through these
endpoints. A capture or workspace owned by another user, a missing one, and
(for captures) a soft-deleted one all return the same `404`.

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| `POST` | `/api/v1/captures` | `201` capture; `200` existing capture when `client_capture_id` was already used | `404` workspace, `409` key belongs to a deleted capture, `422` |
| `GET` | `/api/v1/captures?limit=50&offset=0&workspace_id=&capture_type=` | `200` list of captures | `404` workspace, `422` |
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
| `client_capture_id` | Optional UUID idempotency key |
| `captured_at` | Optional timezone-aware timestamp; defaults to the server time |

The server derives `source_domain` (lowercased host) and an internal
normalized URL (lowercased scheme and host, no fragment) from `source_url`.

Update body: any subset of `workspace_id`, `capture_type`, `content_format`,
`title`, `content`, `source_url` and `source_title`. Omitted fields are
unchanged; `source_url` and `source_title` accept `null` to clear them; the
other fields reject `null`. The result must still satisfy the `source_url`
rule for its `capture_type`, otherwise `422` and nothing changes. A new
`workspace_id` must belong to the signed-in user (`404` otherwise).

List: newest first (`created_at`, then `id`). `limit` is 1–100 (default 50),
`offset` is 0 or more. Soft-deleted captures are never listed. `workspace_id`
must be one of the user's workspaces (`404` otherwise).

### Idempotency

`client_capture_id` is unique per user (index `uq_captures_user_client_id`).
Repeating a create with the same key returns the original capture with `200`
and writes nothing; the rest of the repeated body is ignored. Concurrent
duplicates are resolved by the database, so exactly one row is created. Another
user may use the same key. A key whose capture was soft-deleted returns `409`;
use a new key. Requests without a key are never deduplicated.

### Soft deletion

`DELETE` sets `deleted_at` and keeps the row. Deleted captures disappear from
list, get and update. A workspace that only holds soft-deleted captures still
cannot be deleted (`409`, see Workspaces).

Capture response (tags are not included yet):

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
  "captured_at": "2026-12-01T15:30:48.633000Z",
  "created_at": "2026-12-01T15:30:48.633000Z",
  "updated_at": "2026-12-01T15:30:48.633000Z"
}
```
