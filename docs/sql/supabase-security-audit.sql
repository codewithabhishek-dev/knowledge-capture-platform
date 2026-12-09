-- Read-only security audit for the hosted Supabase project (open issue S1).
--
-- HOW TO RUN: Supabase Dashboard > SQL Editor > paste this whole file > Run.
-- The editor shows only the LAST statement's result, so this is ONE statement that returns
-- ONE row with ONE JSON document. Copy that JSON back. To check the backend's role, run it
-- over the same connection the backend uses (DATABASE_URL) if you can; the "current_user"
-- section says which role actually ran it.
--
-- SAFETY: a single SELECT. No INSERT/UPDATE/DELETE, no DDL, no GRANT/REVOKE, no function calls
-- that change state. It reads catalog metadata only: no row data, no password hashes (pg_roles,
-- never pg_authid), no keys, no tokens, no URLs. Safe to share the output.
--
-- Expected result when the project is safe: every table in "tables" has rls = true and
-- anon/authenticated all false; "policies" only names roles you intend; "default_privileges"
-- grants nothing to anon/authenticated; "functions_executable_by_browser_roles" is empty.

WITH
app(name) AS (
  VALUES ('users'), ('workspaces'), ('captures'), ('tags'), ('capture_tags'),
         ('extension_authorization_codes'), ('extension_sessions'),
         ('extension_refresh_tokens'), ('alembic_version')
),
rel AS (  -- every ordinary/partitioned table, view and materialized view in public
  SELECT c.oid, c.relname, c.relkind, c.relowner, c.relrowsecurity, c.relforcerowsecurity
  FROM pg_class c
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm')
),
browser(role_name) AS (VALUES ('anon'), ('authenticated'), ('service_role')),
priv(p) AS (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'))
SELECT jsonb_pretty(jsonb_build_object(
  'server_version', current_setting('server_version'),
  'current_user', (
    SELECT jsonb_build_object('role', r.rolname, 'superuser', r.rolsuper,
                              'bypassrls', r.rolbypassrls, 'can_login', r.rolcanlogin)
    FROM pg_roles r WHERE r.rolname = current_user),
  'roles', (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'role', r.rolname, 'superuser', r.rolsuper, 'bypassrls', r.rolbypassrls,
             'inherit', r.rolinherit, 'can_login', r.rolcanlogin) ORDER BY r.rolname), '[]')
    FROM pg_roles r
    WHERE r.rolname IN ('anon', 'authenticated', 'service_role', 'authenticator', 'postgres',
                        'supabase_admin', 'supabase_auth_admin', current_user)),
  'role_memberships', (  -- who is a member of whom (e.g. authenticator -> anon/authenticated)
    SELECT coalesce(jsonb_agg(jsonb_build_object('member', m.rolname, 'of', g.rolname)
                              ORDER BY m.rolname, g.rolname), '[]')
    FROM pg_auth_members am
    JOIN pg_roles m ON m.oid = am.member
    JOIN pg_roles g ON g.oid = am.roleid
    WHERE m.rolname IN ('authenticator', 'postgres', current_user)
       OR g.rolname IN ('anon', 'authenticated', 'service_role')),
  'schema_privileges', (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'role', b.role_name,
             'public_usage', has_schema_privilege(b.role_name, 'public', 'USAGE'),
             'public_create', has_schema_privilege(b.role_name, 'public', 'CREATE')
           ) ORDER BY b.role_name), '[]')
    FROM browser b WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = b.role_name)),
  'tables', (  -- ownership, RLS and per-role privileges (table-level OR any column grant)
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'table', r.relname,
      'kind', r.relkind,
      'is_application_table', r.relname IN (SELECT name FROM app),
      'owner', pg_get_userbyid(r.relowner),
      'rls', r.relrowsecurity,
      'rls_forced', r.relforcerowsecurity,
      'privileges', (
        SELECT jsonb_object_agg(b.role_name, (
          SELECT coalesce(jsonb_agg(p.p ORDER BY p.p), '[]')
          FROM priv p
          WHERE has_table_privilege(b.role_name, r.oid, p.p)
             OR (p.p IN ('SELECT', 'INSERT', 'UPDATE', 'REFERENCES')
                 AND has_any_column_privilege(b.role_name, r.oid, p.p))))
        FROM browser b WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = b.role_name))
    ) ORDER BY r.relname), '[]')
    FROM rel r),
  'missing_application_tables', (
    SELECT coalesce(jsonb_agg(a.name ORDER BY a.name), '[]')
    FROM app a WHERE NOT EXISTS (SELECT 1 FROM rel r WHERE r.relname = a.name)),
  'policies', (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'table', p.tablename, 'policy', p.policyname, 'permissive', p.permissive,
             'roles', p.roles, 'command', p.cmd, 'using', p.qual, 'with_check', p.with_check
           ) ORDER BY p.tablename, p.policyname), '[]')
    FROM pg_policies p WHERE p.schemaname = 'public'),
  'default_privileges', (  -- what NEW tables in public will grant automatically
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'grantor', pg_get_userbyid(d.defaclrole),
             'schema', coalesce(d.defaclnamespace::regnamespace::text, '(all schemas)'),
             'object_type', d.defaclobjtype, 'acl', d.defaclacl::text
           ) ORDER BY 1, 2), '[]')
    FROM pg_default_acl d),
  'functions_executable_by_browser_roles', (  -- SECURITY DEFINER functions are a bypass route
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'function', p.oid::regprocedure::text, 'security_definer', p.prosecdef,
             'owner', pg_get_userbyid(p.proowner)) ORDER BY p.oid::regprocedure::text), '[]')
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND (has_function_privilege('anon', p.oid, 'EXECUTE')
        OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))),
  'foreign_keys_to_auth_users', (  -- how application rows hang off Supabase's auth.users
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'table', k.conrelid::regclass::text, 'constraint', k.conname,
             'on_delete', CASE k.confdeltype WHEN 'c' THEN 'CASCADE' WHEN 'n' THEN 'SET NULL'
                                             WHEN 'r' THEN 'RESTRICT' WHEN 'a' THEN 'NO ACTION'
                                             ELSE k.confdeltype::text END
           ) ORDER BY k.conrelid::regclass::text), '[]')
    FROM pg_constraint k
    WHERE k.contype = 'f' AND k.confrelid = to_regclass('auth.users')),
  'realtime_publication_tables', (  -- tables streamed to browsers through Realtime
    SELECT coalesce(jsonb_agg(pt.schemaname || '.' || pt.tablename ORDER BY pt.tablename), '[]')
    FROM pg_publication_tables pt WHERE pt.schemaname = 'public'),
  'migration_version', (
    SELECT CASE WHEN to_regclass('public.alembic_version') IS NULL THEN 'alembic_version table missing'
           ELSE (SELECT string_agg(version_num, ', ') FROM public.alembic_version) END)
)) AS security_audit;
