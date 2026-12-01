# Knowledge Capture Platform — AI Agent Instructions

## 1. Project Overview
This repository contains the Knowledge Capture Platform, a full-stack web application that allows users to capture useful information from websites and organize it into personal workspaces.

The platform consists of:

- A Next.js web application.
- A Chrome browser extension.
- A FastAPI backend.
- Supabase Authentication.
- Supabase managed PostgreSQL.
- A shared TypeScript workspace package.

### Core product workflow

1. A user signs up or logs in through the web application.
2. The user creates or selects a personal workspace.
3. The Chrome extension allows the user to select useful content from a webpage.
4. The extension sends the captured content to the backend.
5. The backend validates authentication and stores the capture.
6. The user can organize, search, and revisit saved information from the web application.
Keep this product workflow and architecture in mind when implementing features.

Do not introduce unrelated functionality without an explicit requirement.

---

## 2. Repository Architecture
This is a monorepo managed using pnpm.

Expected structure:

```
knowledge-capture-platform/
├── apps/
│   ├── web/                 # Next.js web application
│   └── extension/           # Chrome extension
├── backend/                 # FastAPI backend
│   ├── src/
│   │   └── knowledge_capture/
│   ├── alembic/             # Database migrations
│   ├── tests/
│   ├── pyproject.toml
│   └── uv.lock
├── packages/
│   └── shared/              # Shared TypeScript types and utilities
├── .github/
│   └── workflows/           # GitHub Actions
├── docker-compose.yml
├── package.json
├── pnpm-lock.yaml
└── pnpm-workspace.yaml
```
Before assuming a directory or file exists, inspect the actual repository.

### Technology stack
**Frontend**

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS
- shadcn/ui
- pnpm
**Backend**

- Python 3.12
- FastAPI
- SQLAlchemy async
- Pydantic
- Alembic
- uv
**Database and authentication**

- Supabase Authentication
- Supabase managed PostgreSQL
**Browser extension**

- Chrome Extension APIs
- TypeScript
**Infrastructure**

- Docker
- Docker Compose
- GitHub Actions
Do not upgrade dependencies or change the technology stack unless explicitly requested or necessary to resolve a verified issue.

---

## 3. Mandatory Development Principles

### SOLID
Follow SOLID principles where they provide meaningful benefits.

- Single Responsibility: each module should have one clear responsibility.
- Open/Closed: extend functionality without unnecessary modifications to stable code.
- Liskov Substitution: implementations should respect their expected contracts.
- Interface Segregation: avoid unnecessarily large interfaces.
- Dependency Inversion: high-level business logic should not depend directly on low-level implementation details.
Do not introduce abstractions merely to demonstrate SOLID.

### DRY

- Avoid duplicated business logic.
- Reuse existing components, hooks, services, schemas, and utilities.
- Extract shared logic when it has a clear purpose.
- Avoid premature abstraction.

### Clean Code

- Use descriptive names.
- Keep functions small and focused.
- Prefer explicit and readable logic.
- Avoid deeply nested conditionals.
- Avoid unnecessary comments that repeat what the code already says.
- Add comments for non-obvious decisions and business rules.
- Avoid overly clever implementations.

### KISS
Prefer the simplest correct implementation.

Do not introduce unnecessary design patterns, dependencies, frameworks, abstractions, or configuration layers.

---

## 4. AI Agent Working Protocol
Before implementing any task:

1. Read the relevant repository instructions.
2. Inspect Git status.
3. Understand the existing implementation.
4. Identify related modules and dependencies.
5. Search for existing reusable solutions.
6. Read relevant documentation.
7. Identify possible side effects.
8. Explain the problem and proposed approach for complex or risky changes.
Never assume that a feature is missing before searching the existing codebase.

### Change management

- Make only changes required by the task.
- Preserve unrelated modifications.
- Do not overwrite existing files blindly.
- Do not remove working functionality to simplify implementation.
- Do not silently change existing API contracts.
- Do not introduce breaking changes without explaining them.
- Do not edit generated files unless explicitly required.
If a requirement is ambiguous, ask one focused clarification rather than inventing business rules.

### Git safety
Never execute the following without explicit approval:

- `git commit`
- `git push`
- Creating pull requests
- Merging pull requests
- Deploying to production
- Destructive Git operations
Never discard uncommitted changes.

---

## 5. Next.js Development Rules

### Version awareness
This project uses Next.js 16.

The installed version's documentation is the source of truth.

Before implementing or modifying Next.js functionality:

1. Locate the installed Next.js documentation.
2. Read the relevant guide under `node_modules/next/dist/docs/`.
3. Verify the APIs and conventions against the installed version.
4. Follow deprecation notices.
5. Avoid relying on outdated examples from previous Next.js versions.
Never assume that older Next.js conventions still apply.

### React and TypeScript

- Prefer Server Components by default.
- Use Client Components only when browser APIs, state, effects, or client-side interactions are required.
- Keep client-side JavaScript minimal.
- Avoid unnecessary `useEffect`.
- Use proper TypeScript types.
- Avoid `any` unless there is a documented reason.
- Keep data-fetching logic in appropriate server-side or service layers.
- Handle loading, error, and empty states.
- Avoid duplicating API request logic.

### Next.js configuration

- Preserve existing Next.js configuration unless changes are required.
- Understand the implications of caching and rendering configuration before modifying them.
- Ensure shared workspace packages are configured correctly.
- Consider monorepo output tracing when modifying standalone Docker builds.

---

## 6. Frontend Architecture and UI Rules

### Component design

- Prefer reusable components.
- Separate business logic from presentation.
- Avoid unnecessarily large page components.
- Keep components focused on a single responsibility.
- Reuse existing shadcn/ui components.
- Do not recreate UI primitives that already exist in the project.

### UI consistency

- Follow the existing design system.
- Use consistent spacing, typography, colors, and responsive behavior.
- Ensure mobile and desktop layouts work correctly.
- Provide accessible labels and keyboard interactions.
- Use semantic HTML.
- Handle disabled, loading, error, and success states.

### Forms

- Validate input on both frontend and backend.
- Display understandable validation errors.
- Avoid duplicating validation rules unnecessarily.
- Prevent accidental multiple submissions where appropriate.

### State management

- Use local React state for local UI state.
- Use existing project state-management solutions for shared state.
- Avoid introducing another state-management library without justification.
- Keep server data and UI state conceptually separate.

---

## 7. Backend Architecture and Rules

### FastAPI
Follow the existing backend structure.

Keep responsibilities separated:

- API routes: HTTP request and response handling.
- Schemas: request and response validation.
- Services: business logic.
- Models: database representation.
- Repositories: data access where the existing architecture uses them.
- Dependencies: authentication and dependency injection.
Do not put complex business logic directly inside route handlers.

### SQLAlchemy

- Use the existing asynchronous database configuration.
- Follow existing session-management patterns.
- Avoid blocking database operations in asynchronous routes.
- Prevent N+1 queries where possible.
- Use appropriate relationships and loading strategies.
- Handle transactions deliberately.
- Avoid unnecessary database queries.

### Database migrations

- Use Alembic for schema changes.
- Never manually modify an existing production database schema as a substitute for migrations.
- Review generated migrations before applying them.
- Avoid destructive migrations unless explicitly approved.
- Keep migrations reversible where reasonably possible.
- Do not run production migrations without explicit authorization.

### API design

- Follow existing endpoint naming conventions.
- Use appropriate HTTP status codes.
- Validate all untrusted input.
- Return consistent response structures.
- Handle expected errors explicitly.
- Do not expose internal stack traces or sensitive implementation details.
- Preserve API compatibility unless a breaking change is approved.

---

## 8. Authentication and Security
Supabase Authentication is responsible for user authentication.

The backend must independently validate authentication credentials before performing protected operations.

Security requirements:

- Never trust a user ID supplied by the browser without authorization checks.
- Enforce ownership checks for workspaces and captures.
- Prevent users from accessing another user's private resources.
- Validate tokens using the established authentication implementation.
- Keep private credentials server-side.
- Never expose service-role keys to the frontend.
- Never hardcode passwords, tokens, or API keys.
- Never commit `.env` files.
- Validate environment configuration safely.
- Avoid logging access tokens, passwords, or sensitive personal information.
Supabase Row Level Security policies should support the intended data-access model.

Do not assume that frontend authorization alone provides security.

---

## 9. Chrome Extension Rules
The Chrome extension is a separate execution environment from the Next.js application.

Keep the following responsibilities clear:

- Content scripts interact with webpage content.
- Background/service-worker logic manages extension-level operations.
- Popup UI handles extension interactions.
- Authentication and API communication follow the established extension authentication flow.
Security requirements:

- Request only necessary Chrome permissions.
- Validate messages exchanged between extension components.
- Never trust arbitrary webpage input.
- Avoid unnecessarily broad host permissions.
- Never expose private backend credentials in extension code.
- Handle expired authentication sessions.
- Handle network errors gracefully.
Do not assume the extension can access Next.js server-side functionality directly.

---

## 10. Shared Package Rules
The `packages/shared` workspace package contains functionality intended for reuse across compatible TypeScript applications.

Use it for genuinely shared:

- Type definitions.
- API contracts.
- Validation schemas where appropriate.
- Common utilities.
Avoid placing frontend-specific UI components or backend-only implementation details into this package.

Keep package exports explicit and maintainable.

When modifying shared contracts, inspect all consumers before making changes.

---

## 11. Docker and Infrastructure Rules
Docker configuration must support the actual monorepo architecture.

### Frontend

- Build from the repository root.
- Preserve pnpm workspace resolution.
- Include the shared workspace package.
- Use multi-stage builds.
- Use Next.js standalone output for production when configured.
- Run the production process as a non-root user.
- Keep build dependencies out of the production runtime image.

### Backend

- Use Python 3.12.
- Use uv and the committed lockfile.
- Install dependencies reproducibly.
- Preserve the existing Alembic configuration.
- Run production as a non-root user.
- Use the correct ASGI application import path.
- Do not use development reload in production.

### Environment configuration
Understand the distinction between:

- Docker build arguments.
- Docker runtime environment variables.
- Compose variable interpolation.
- Service-level `env_file`.
- Next.js `NEXT_PUBLIC_*` variables.
Never embed private credentials into frontend images.

Never copy local `.env` files into Docker images.

### Database
The project uses Supabase managed PostgreSQL.

Do not introduce a local PostgreSQL service into Docker Compose unless explicitly requested.

Do not run database migrations automatically in an uncontrolled production container startup process.

---

## 12. Testing and Quality Assurance
Every meaningful code change should have appropriate validation.

### Frontend
Depending on the task, run:

- TypeScript checks.
- ESLint.
- Production build.
- Relevant unit or integration tests.
- Relevant Playwright tests.

### Backend
Depending on the task, run:

- Ruff linting.
- Ruff formatting checks.
- Mypy where configured.
- Pytest.
- Relevant integration tests.
- Alembic migration checks where applicable.

### Integration
For cross-service changes, verify:

- Authentication flow.
- API contracts.
- Database behavior.
- Error handling.
- Relevant extension-to-backend communication.
Do not claim tests passed without executing them.

If a test cannot be run, explain why.

Do not weaken tests merely to make a build pass.

---

## 13. GitHub Actions and CI/CD

- Keep CI checks reproducible.
- Use lockfiles and frozen dependency installation.
- Separate frontend and backend checks where appropriate.
- Avoid exposing secrets in logs.
- Use GitHub Secrets or environment-scoped secrets for private credentials.
- Do not run deployments from CI unless explicitly configured and approved.
- Keep CI failures visible; do not silently ignore errors.

---

## 14. Documentation Requirements
When introducing meaningful architectural changes:

- Update the relevant README or technical documentation.
- Document required environment variables.
- Document setup and execution commands.
- Document migration requirements.
- Explain breaking changes.
- Keep instructions consistent with the actual code.
Do not generate unnecessary documentation for trivial changes.

---

## 15. Required Final Response from AI Agents
After completing a task, provide a concise but useful report:

### 1. Problem
What was the original problem?

### 2. Root Cause
Why did it happen?

### 3. Implementation
What did you change and why?

### 4. Files Changed
List every modified or created file.

### 5. Validation
List commands actually executed and their results.

### 6. Remaining Issues
Explain any incomplete work, risks, or manual steps.

### 7. Git Status
Report whether there are uncommitted changes.

Never claim completion if validation is incomplete.

---

## 16. Most Important Rule
Understand the existing system before changing it.

The objective is not to produce the maximum amount of code.

The objective is to produce the smallest correct, secure, maintainable change that solves the actual problem while preserving existing functionality.

Follow the installed framework documentation, existing project conventions, and explicit task requirements.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
