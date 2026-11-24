# Web feature boundaries

Place feature-owned components, hooks, and API operations in the relevant directory:

- `auth/` for Supabase sign-in and session behavior.
- `workspaces/` for workspace selection and membership.
- `items/` for captured knowledge entries.
- `search/` for item search.
- `onboarding/` for first-use flows.

Shared presentation components belong in `src/components`; cross-cutting browser
and Supabase clients belong in `src/lib`.
