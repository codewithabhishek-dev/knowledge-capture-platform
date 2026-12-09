# Web feature boundaries

Feature-owned components, hooks, and API operations live in the relevant directory:

- `auth/` for Supabase sign-in and session behavior.
- `workspaces/` for the workspace list/create hooks, create dialog and form validation.
- `tags/` for tag data hooks, validation, the create/rename and delete dialogs and the `/app/tags` page.
- `captures/` for capture browsing, search/filters (URL state), create/edit,
  detail, deletion and tag assignment. See CLAUDE.md, "Capture frontend".
- `settings/` for the settings sections (appearance is functional).

Shared presentation components belong in `src/components`; cross-cutting browser
and Supabase clients, and the backend fetch wrapper (`api-request.ts`), belong in `src/lib`.
