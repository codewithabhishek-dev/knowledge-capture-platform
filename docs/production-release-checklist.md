# Extension production configuration checklist

Nothing in this repository assumes a production origin. These values must come from you;
none of them are secrets, and none are ever put in `.env.example` files or committed.

| Value | Used by | Where it goes |
|---|---|---|
| API origin, e.g. `https://<api-host>` | extension build, manifest | `VITE_API_URL=https://<api-host>/api/v1` (build-time env) |
| Website origin | extension build | `VITE_WEB_APP_URL=https://<web-host>` (build-time env) |
| Extension ID of the build users install | backend | `EXTENSION_CLIENTS={"<id>":"https://<id>.chromiumapp.org/"}` in the backend's environment |
| Website origin(s) | backend CORS | `ALLOWED_HOSTS=["https://<web-host>"]` (the extension origin is added from `EXTENSION_CLIENTS`) |
| Website `NEXT_PUBLIC_API_URL` | website build | the same API origin, `https://<api-host>/api/v1` |
| Supabase redirect allowlist | Supabase Auth | add `https://<web-host>/auth/callback` |
| Backend `SECRET_KEY` | backend | at least 32 random bytes; extension auth answers 503 below that. It must be named exactly `SECRET_KEY` in the env file the `api` container receives (`backend/.env`); a misspelled name is ignored |
| Proxy trust | backend | set `FORWARDED_ALLOW_IPS` to your reverse proxy's address (see rate limits below) |

## Extension ID

The ID of an unpacked extension depends on where it is loaded from, and a Chrome Web Store
build gets its own ID. Decide the ID **before** configuring the backend: build, load or
upload once, read the ID from `chrome://extensions`, then set `EXTENSION_CLIENTS`. A mismatch
makes `/extension/authorize` answer 400 ("Unregistered extension client or redirect URI").

## Build (does not deploy or publish anything)

```bash
corepack pnpm install --frozen-lockfile
VITE_API_URL=https://<api-host>/api/v1 VITE_WEB_APP_URL=https://<web-host> \
  corepack pnpm --filter @knowledge-capture/extension build
```

The build refuses missing, non-`https` or credential-bearing URLs. Then check
`apps/extension/dist/manifest.json`:

- `host_permissions` is exactly `["https://<api-host>/*"]`.
- `permissions` is exactly `activeTab`, `contextMenus`, `identity`, `notifications`, `scripting`, `storage`.
- `icons/icon-128.png` is in `dist` and referenced by `icons` and `action.default_icon`.
- No `content_scripts`. `grep -r localhost apps/extension/dist` finds nothing.

## Rate limits and proxies

The authentication endpoints are rate limited per process, by client address (and, for
`/extension/authorize`, per signed-in user). Behind a reverse proxy uvicorn must trust the
proxy to see real client addresses (`FORWARDED_ALLOW_IPS=<proxy address>`); otherwise all users
share the proxy's address and its limit. Limits are per API instance: with more than one
instance the effective limit is multiplied, so strict global limits need a shared store or
proxy-level limits.

## Blocking items before a release

- Hosted Supabase RLS/grants audit reviewed (`docs/sql/supabase-security-audit.sql`, S1).
- A real-Supabase run of `docs/real-auth-test-checklist.md`.
- The toolbar-click path tested by hand (automation cannot click the toolbar button).
