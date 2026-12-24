# Backend cold starts

## Why
The backend runs on a Render free web service, which sleeps after about 15 minutes without
traffic and needs up to about a minute to start again. Requests made meanwhile fail or stall.

## Health endpoint
`GET /api/v1/health` returns `200 {"status":"ok"}`. It is public and does not touch the database,
so it proves the process is up, not that the database works. `GET /health` answers the same and
remains the container health check.

## Waking and retries
`apps/web/src/lib/backend-readiness.ts` calls `${NEXT_PUBLIC_API_URL}/health`; the request itself
wakes the service.

- Retried: network errors, per-attempt timeouts (30 s), 408, 429, 5xx, and a 200 without the
  expected body. Delays: 1, 2, 4, 8, then 10 s. Overall limit: 120 s.
- Not retried: any other status (reported as unavailable) and an offline browser.
- Callers share one series of requests; it stops when all of them cancel.
- A successful answer is reused for 60 s.
- Only this GET is retried. Sign-in, sign-up and other state-changing requests never are.

## Authentication screens
Email sign-in, sign-up and "Continue with Google" wait for the check, then call Supabase exactly
as before. Switching between sign in and sign up, or leaving the screen, cancels the wait.

Because of this gate, **nobody can sign in while the backend is down**, even if Supabase is up.

The check is not repeated on `/auth/callback`: Google sign-in starts only after the backend
answered. Password recovery is not gated.

## Signed-in requests
A restored session skips the authentication screens, so `apiRequest` (every dashboard query and
mutation) waits for the same check before sending. The dashboard itself renders at once.

- A check is made only on a fresh page load, after 10 minutes without an answer from the backend,
  or after a network failure or 502/503/504. Any other answer counts as proof it is awake.
- Held requests are sent once, after the backend answers, with the session read again. A request is
  dropped if the account changed while it waited.
- A banner says the server is waking. If the wake-up fails, requests fail at once (no more health
  checks) until "Try again", which reloads only the failed queries. An offline failure is not held.
- A failed check never signs the user out.
- A wake-up that has started runs to its 120 s limit even if the page that asked is left.

The extension consent page calls the backend directly and is not gated.

## Testing locally
1. Start the web app and leave the API stopped.
2. Open `/auth/login` and submit: the button shows "Waking up server...".
3. Start the API within 120 s: sign-in continues. Otherwise the button shows "Try again".

## Render settings
None are required by this feature. Existing settings still apply: the web build's
`NEXT_PUBLIC_API_URL` must point at the service's `/api/v1`, and `ALLOWED_HOSTS` on the API must
contain the web origin. A wrong value in either looks like a sleeping server and ends in the
timeout message.
