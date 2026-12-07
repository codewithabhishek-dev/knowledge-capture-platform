# AGENTS.md — Project-Wide Development Instructions

These instructions apply to the entire Knowledge Capture Platform repository.

All AI coding agents working on this project must follow these rules.

---

## 1. Project Architecture

Before making changes:

- Inspect the existing project structure.
- Understand the existing architecture and coding conventions.
- Check existing components before creating new ones.
- Follow the existing pnpm monorepo structure.
- Keep frontend and backend responsibilities separate.
- Avoid unnecessary architectural changes.

Frontend location: `apps/web`

Backend location: `backend`

---

## 2. Mandatory shadcn/ui Usage

**shadcn/ui is the mandatory default component library for all frontend UI development.**

Whenever creating, modifying, or redesigning frontend components, use shadcn/ui wherever an appropriate component exists.

Official documentation: https://ui.shadcn.com/docs

### Components to use

Prefer shadcn/ui components for:

- Button
- Input
- Textarea
- Label
- Card
- Dialog
- Alert Dialog
- Dropdown Menu
- Select
- Combobox
- Table
- Tabs
- Sidebar
- Sheet
- Tooltip
- Popover
- Checkbox
- Radio Group
- Switch
- Badge
- Alert
- Skeleton
- Progress
- Calendar
- Form
- Command
- Toast / Sonner

### Strict Rules

1. Never create a custom button when shadcn/ui Button is available.
2. Never create custom inputs when shadcn/ui Input is available.
3. Never create custom dialogs when shadcn/ui Dialog is available.
4. Never recreate components that already exist in shadcn/ui.
5. Never introduce another UI component library without explicit permission.
6. Always check existing shadcn/ui components before creating a new component.
7. Reuse existing components instead of duplicating them.

### When a component is missing

- Check the official shadcn/ui component library.
- Add the required component using the shadcn CLI.
- Follow the existing project component conventions.
- Only implement custom UI when shadcn/ui genuinely does not provide the required functionality.

### Customization

You may customize shadcn/ui components using:

- Tailwind CSS
- Variants and sizes
- CSS variables
- Design tokens
- Component composition

Custom styling is allowed, but shadcn/ui should remain the foundation.

---

## 3. Design Consistency

Maintain a consistent, professional, modern interface.

Follow these principles:

- Consistent spacing and typography.
- Consistent colors and border radius.
- Responsive layouts.
- Accessible UI components.
- Clear visual hierarchy.
- Proper loading, error, empty, and success states.
- Light and dark mode compatibility where configured.

Avoid unnecessary animations, excessive gradients, and inconsistent styling.

---

## 4. Frontend Development Rules

- Use the existing Next.js and React architecture.
- Use TypeScript.
- Prefer reusable components.
- Avoid unnecessary client components.
- Use Server Components by default where appropriate.
- Use Client Components only when interactivity requires them.
- Keep components small and maintainable.
- Follow existing naming conventions.
- Avoid unnecessary dependencies.

---

## 5. Backend and Authentication Protection

Do not modify existing backend or authentication functionality unless explicitly requested.

Preserve:

- Supabase authentication.
- Protected routes.
- Existing API endpoints.
- Database models.
- Alembic migrations.
- Existing business logic.
- Authorization and access-control rules.

Never bypass authentication or authorization for UI convenience.

---

## 6. Docker and Development Environment

- Respect the existing Docker Compose configuration.
- Respect the pnpm workspace.
- Do not unnecessarily modify Dockerfiles.
- Do not rebuild images when ordinary development changes do not require it.
- Preserve the existing development workflow.

---

## 7. Code Quality

Before completing a task:

- Check TypeScript errors.
- Check linting errors.
- Run relevant tests.
- Verify imports and dependencies.
- Remove unused code introduced by your changes.
- Check for duplicate components.
- Fix issues introduced by your implementation.

Do not claim tests passed unless you actually ran them.

---

## 8. Important Restrictions

- Do not remove existing features.
- Do not modify unrelated files.
- Do not overwrite configurations blindly.
- Do not introduce unnecessary packages.
- Do not duplicate existing functionality.
- Do not make destructive database changes.
- Do not run database migrations unless explicitly instructed.

---

## 9. Final Response

After completing a task, briefly explain:

1. What you changed.
2. Which files you modified.
3. Which shadcn/ui components you used or added.
4. Whether dependencies changed.
5. Which tests and checks you performed.
6. Any remaining issues.

---

# MOST IMPORTANT RULE

**Always use shadcn/ui first when developing frontend UI.**

**Custom UI components are a last resort, not the default.**

Follow these instructions for every future task in this repository. Do not wait for the user to remind you.