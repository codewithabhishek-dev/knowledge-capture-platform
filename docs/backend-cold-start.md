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

## How signed-in requests are implemented

### Why the check sits in `apiRequest`
Every dashboard query and mutation goes through `apiRequest` (`apps/web/src/lib/api-request.ts`).
Waiting there covers all of them without changing any query hook, query key or cache setting, and
covers new hooks automatically. The dashboard shell and cached sidebar lists still render at once.

### Request flow
1. Read the Supabase session. Without an access token the request fails with 401 and the backend is
   not woken.
2. If the backend answered within the last 10 minutes, send the request.
3. Otherwise `requireBackend()` waits for `GET /health`.
4. Read the session again. If the user changed during the wait, drop the request (401).
5. Send the request. A 502/503/504, network error or timeout marks the backend stale
   (`noteBackendFailure`); any other answer marks it awake (`noteBackendResponse`).

The existing single refresh and retry on 401 is unchanged.

### Readiness state (`apps/web/src/lib/backend-readiness.ts`)
| Function | Purpose |
|---|---|
| `waitForBackend` | The wake-up loop, shared by sign-in and signed-in requests |
| `requireBackend` | `waitForBackend` for signed-in requests: publishes state and holds a failure |
| `retryBackend` | Clears a held failure and checks again |
| `noteBackendResponse`, `noteBackendFailure` | Record what the last request showed |
| `isBackendRecentlyReady` | Whether a request can be sent without a check (10 minutes) |
| `subscribeBackendState`, `getBackendState` | State for the UI: `ok`, `waking` or `unavailable` |

Two time limits apply. Sign-in reuses a successful check for 60 s; signed-in requests accept any
backend answer from the last 10 minutes, which is below Render's 15 minute idle limit.

The state lives in the module, not in React context, so a full page load starts fresh and client
navigation keeps it. Concurrent callers join the same run, so there is one series of health checks.

### Banner
`apps/web/src/components/layout/backend-banner.tsx`, rendered by `DashboardLayout`, reads the state
with `useSyncExternalStore`, so only the banner re-renders when it changes. "Try again" calls
`retryBackend()` and then refetches only the active queries that are in error.

The "Try again" buttons inside individual dashboard cards do not clear a held failure, so they fail
immediately until the banner's button succeeds.

### Files
| File | Role |
|---|---|
| `lib/api-request.ts` | Holds requests until the backend is ready |
| `lib/backend-readiness.ts` | Wake-up loop and readiness state |
| `lib/api-url.ts` | `API_URL`, separate so the two files above do not import each other |
| `components/layout/backend-banner.tsx` | Waking and unavailable notice |
| `components/ui/alert.tsx` | shadcn `Alert`, used by the banner |

Paths are under `apps/web/src/`.

### Tests
- `lib/api-request.readiness.test.ts`: shared wake-up, when checks repeat, held failure and retry,
  offline recovery, signed-out and changed-account requests.
- `app/authentication.test.tsx`: a restored session with a sleeping backend sends no data request
  before the health check succeeds.

## Testing locally
1. Start the web app and leave the API stopped.
2. Open `/auth/login` and submit: the button shows "Waking up server...".
3. Start the API within 120 s: sign-in continues. Otherwise the button shows "Try again".
4. For a restored session: sign in, stop the API, reload `/app`. The waking banner appears, and data
   loads once the API is started again.

## Render settings
None are required by this feature. Existing settings still apply: the web build's
`NEXT_PUBLIC_API_URL` must point at the service's `/api/v1`, and `ALLOWED_HOSTS` on the API must
contain the web origin. A wrong value in either looks like a sleeping server and ends in the
timeout message.
