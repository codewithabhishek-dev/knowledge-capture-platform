-- PROPOSED deny-by-default remediation for open issue S1. NOT APPLIED ANYWHERE.
-- This is deliberately not in backend/alembic/versions: nothing may run it until the hosted
-- audit (supabase-security-audit.sql) has been reviewed and the change has been approved.
--
-- Why this is safe for the application: the web app uses Supabase only for Auth (it never
-- queries tables through the Supabase REST API), and the extension talks only to FastAPI. So
-- `anon` and `authenticated` need no table access at all, and FastAPI connects as the role in
-- DATABASE_URL, which is not one of them.
--
-- What it does, for every application table in public:
--   1. refuses to run unless the BACKEND role (the user in DATABASE_URL, named below) can keep
--      working after RLS is switched on: it must own every application table or have
--      BYPASSRLS/superuser. Otherwise enabling RLS would lock the backend out.
--      Run the script as the TABLE OWNER (in the Supabase SQL Editor that is `postgres`);
--      ENABLE ROW LEVEL SECURITY needs ownership, which a BYPASSRLS-only role does not have.
--   2. ENABLE ROW LEVEL SECURITY (no policy for anon/authenticated => no rows, defence in depth)
--   3. REVOKE ALL from anon and authenticated (privileges, not just rows)
--   4. stops FUTURE tables created by this role in public from being granted to them.
-- The existing workspaces_owner_access policy stays; with the grant revoked it is dormant.
-- service_role is untouched (it bypasses RLS and the backend does not use it).
--
-- Not done here (decide after reading the audit): changes to default privileges granted by
-- other roles (e.g. supabase_admin), Realtime publications, exposed functions.
--
-- BEFORE RUNNING: replace the placeholder backend_role below with the role from the audit's
-- "current_user" section when run over DATABASE_URL. The script aborts while it is a placeholder.
--
-- Rollback (re-opens browser access; only if something unexpected depends on it):
--   ALTER TABLE public.<t> DISABLE ROW LEVEL SECURITY;  GRANT ALL ON public.<t> TO anon, authenticated;
--   (workspaces: keep RLS enabled, it had it before.)

BEGIN;

DO $$
DECLARE
  app_tables text[] := ARRAY['users', 'workspaces', 'captures', 'tags', 'capture_tags',
                             'extension_authorization_codes', 'extension_sessions',
                             'extension_refresh_tokens', 'alembic_version'];
  backend_role text := 'REPLACE_WITH_BACKEND_ROLE';
  t text;
  browser_role text;
  can_bypass boolean;
BEGIN
  SELECT rolsuper OR rolbypassrls INTO can_bypass FROM pg_roles WHERE rolname = backend_role;
  IF can_bypass IS NULL THEN
    RAISE EXCEPTION 'Aborting: backend_role % is not a role in this database. Edit the script first.', backend_role;
  END IF;

  FOREACH t IN ARRAY app_tables LOOP
    IF to_regclass(format('public.%I', t)) IS NULL THEN
      CONTINUE;  -- not created yet in this database
    END IF;
    IF NOT can_bypass AND NOT EXISTS (
      SELECT 1 FROM pg_tables
      WHERE schemaname = 'public' AND tablename = t AND tableowner = backend_role
    ) THEN
      RAISE EXCEPTION
        'Aborting: backend role % neither owns public.% nor has BYPASSRLS. Enabling RLS would lock it out.',
        backend_role, t;
    END IF;
  END LOOP;

  FOREACH t IN ARRAY app_tables LOOP
    IF to_regclass(format('public.%I', t)) IS NULL THEN
      CONTINUE;
    END IF;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      -- Supabase always has these roles; a plain PostgreSQL test database may not.
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', t, browser_role);
      END IF;
    END LOOP;
  END LOOP;

  FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', browser_role);
    END IF;
  END LOOP;
END $$;

COMMIT;
