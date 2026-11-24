# Authentication flow

Supabase Auth is the selected identity provider. The web application currently
contains browser-based login and registration screens and an `/auth/callback`
route that exchanges an authorization code for a Supabase session. Configure
`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the web app.

The backend does not yet validate Supabase access tokens, and there is no
server-side session middleware or extension sign-in handoff. Do not expose
`SUPABASE_SERVICE_ROLE_KEY` to the browser or extension. Those integration
steps remain future work.
