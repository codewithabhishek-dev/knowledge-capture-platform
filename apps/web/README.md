# Web application

Next.js App Router application. Route groups are organized under `src/app/`:
`(marketing)` for public pages, `(auth)` for sign-in and registration, and
`(app)` for authenticated application routes. Route groups do not add URL
segments; the protected application routes retain the `/app` path prefix.

Run from the repository root with `pnpm --filter @knowledge-capture/web dev`.
Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in
`.env.local` before using the auth routes.
In the Supabase Dashboard, disable **Confirm email** under Authentication >
Email provider settings so new accounts receive an immediate session.
