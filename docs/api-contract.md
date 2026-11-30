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
