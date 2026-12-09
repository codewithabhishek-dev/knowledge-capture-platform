# Real Supabase authentication test (manual)

Every automated browser run so far used a **stub** Supabase, so real sign-in is **not
verified**. This checklist runs the whole flow against your real Supabase project. Use a
test project or a throwaway account. **Never paste tokens or keys anywhere**, including into
chat; the only token-touching step below runs inside your own browser console and prints
nothing but HTTP status codes.

## Setup (once)

1. Backend: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SECRET_KEY` (32+ bytes)
   in `backend/.env`; run it (`uv run uvicorn knowledge_capture.main:app`). Migrations applied
   to the database you use (`alembic upgrade head`; check which first with
   `uv run alembic current`).
2. Website: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `NEXT_PUBLIC_API_URL` in `apps/web/.env.local`; `corepack pnpm --filter
   @knowledge-capture/web dev`.
3. Supabase Dashboard: add `http://localhost:3000/auth/callback` to the redirect allowlist; for
   a quick test disable **Confirm email** (or confirm the address by hand).
4. Extension: `corepack pnpm --filter @knowledge-capture/extension build:dev`, load
   `apps/extension/dist` unpacked in Chrome, copy its ID from `chrome://extensions`.
5. Backend env: `EXTENSION_CLIENTS={"<id>":"https://<id>.chromiumapp.org/"}`; restart it.

## Steps and what to expect

| # | Do | Expected |
|---|---|---|
| 1 | Register or sign in on the website with a real account | lands on `/app`; no console errors |
| 2 | Create a workspace and two tags in the website | they appear in the sidebar |
| 3 | Open any ordinary web page, select a paragraph | text highlighted |
| 4 | Click the extension's toolbar button | popup shows "Connect your account" (not the form) |
| 5 | Click Connect | a Chrome window opens the website's consent page ("Allow access" / "Deny") |
| 6 | Click Allow access | window closes; popup shows "Connected" |
| 7 | Re-open the popup on the page with the selection | source title, URL and the selected text are shown; your default workspace is preselected |
| 8 | Change the title, pick a workspace, add both tags, Save Capture | "Saved to your library" |
| 9 | Website > All Captures | the capture is there with the original URL/title, the workspace and both tags; the workspace and tag filters find it |
| 10 | Select nothing, open the popup | "No text is selected" with a retry; no Save button |
| 11 | Open the popup on `chrome://extensions` | "works on web pages" message |
| 12 | `chrome://extensions` > extension > Service worker > Console: run the snippet below | prints `200` |
| 13 | Popup > Disconnect | back to "Connect your account" |
| 14 | Run the snippet again (same console, before reloading anything) | prints `Not connected` (tokens are gone) |
| 15 | Reconnect, then in Supabase SQL Editor run `update extension_sessions set revoked_at = now() where revoked_at is null;` on the **test** project only; open the popup | back to "Connect your account" |
| 16 | Close and reopen the popup, switch tabs, restart Chrome | still "Connected"; Connect is never shown while the session is valid |
| 17 | Select text, right-click | the menu shows **Save to Knowledge Capture** exactly once (also after reloading the extension) |
| 18 | Click it | a capture window opens with the text prefilled, the page title and URL; **no capture exists yet** (check All Captures) |
| 19 | Pick a workspace, add two tags, click Save once | "Saved to your library"; exactly one capture appears in All Captures within ~15 s without refreshing, in that workspace and under both tag filters; Cancel instead closes the window and saves nothing |
| 19b | Disconnect, select text, right-click > Save | the window shows Connect; after Allow access the form shows the same text; nothing was saved before you click Save |
| 20 | Stop the API, click Save in the window, then start the API and click Save again | an error and Save re-enabled; afterwards exactly one capture exists. With the API stopped the popup shows "Try again", not Connect |

Snippet for steps 12 and 14 (runs in the extension's own console; shows only status codes):

```js
chrome.storage.local.get("extensionAuthTokens").then(async ({ extensionAuthTokens: t }) => {
  if (!t) return console.log("Not connected");
  const r = await fetch("<API origin>/api/v1/captures?limit=1", { headers: { Authorization: "Bearer " + t.accessToken } });
  console.log(r.status);
});
```

To prove a *revoked* token is refused (step 15), run the snippet with a token captured
**before** disconnecting by keeping it in a variable (`globalThis.old = t.accessToken`), then
fetch with `globalThis.old` after disconnecting: it must print `401`.

## Record

For each step note pass/fail and any console error. Anything that is not exactly as expected
is a bug to report with the step number; do not include tokens, cookies or keys.
