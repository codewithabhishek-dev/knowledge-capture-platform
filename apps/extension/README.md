# Chrome extension

The extension uses the website's Supabase session only to approve a connection.
It then exchanges a one-time PKCE code with FastAPI and keeps its own access and
refresh tokens in trusted extension storage. The service worker owns token use;
the popup receives only connection status and never receives either token.

## Local setup

1. Copy `.env.example` to `.env` and set `VITE_WEB_APP_URL` and `VITE_API_URL`.
   These are public service URLs, not credentials.
2. Build with `corepack pnpm --filter @knowledge-capture/extension build`.
3. Load `apps/extension/dist` as an unpacked extension from
   `chrome://extensions` and copy its generated ID.
4. Set `EXTENSION_CLIENTS` in `backend/.env` to a JSON mapping from that ID to
   its exact callback, for example:

   ```env
   EXTENSION_CLIENTS={"<extension-id>":"https://<extension-id>.chromiumapp.org/"}
   ```

5. Restart FastAPI. The manifest currently grants API host access to
   `http://localhost:8000`. For a deployed backend, add its exact host to
   `host_permissions` in `public/manifest.json` before building.

Chrome generates the callback from the installed extension ID through
`chrome.identity.getRedirectURL()`. The backend compares both the ID and
callback against `EXTENSION_CLIENTS`; it does not accept a callback supplied by
an arbitrary client.

The content script is still not registered or injected. The extension
authentication flow can verify its protected session at
`GET /api/v1/extension/session`; capture creation endpoints are not part of this
authentication implementation.
