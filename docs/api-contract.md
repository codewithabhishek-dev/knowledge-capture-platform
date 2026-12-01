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

