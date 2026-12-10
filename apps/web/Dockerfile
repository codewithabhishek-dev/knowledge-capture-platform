# syntax=docker/dockerfile:1
#
# Next.js frontend image.
# Build context MUST be the repository root (the app depends on the
# `@knowledge-capture/shared` workspace package):
#   docker build -f apps/web/Dockerfile .
#
# Stages:
#   base         Node + pinned pnpm
#   deps         Workspace dependencies (cached separately from source)
#   development  Next.js dev server (used by docker-compose.dev.yml)
#   builder      Production build -> .next/standalone
#   production   Minimal non-root runtime (default target)

# Matches .nvmrc (22). Alpine keeps the image small; the lockfile includes the
# musl builds of Next SWC / Tailwind Oxide / lightningcss.
ARG NODE_IMAGE=node:22-alpine

# ---------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS base
# Same pnpm version as `packageManager` in the root package.json.
ARG PNPM_VERSION=10.15.0
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /app

# ---------------------------------------------------------------------------
FROM base AS deps
# Copy only manifests first so this layer is reused until dependencies change.
# Every workspace manifest is needed for the lockfile to resolve under --frozen-lockfile.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/extension/package.json apps/extension/
COPY packages/shared/package.json packages/shared/
# `web...` = the web app plus its workspace dependencies (shared); extension and
# root-only tools (Playwright) are skipped.
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter "@knowledge-capture/web..."

# ---------------------------------------------------------------------------
FROM deps AS development
COPY apps/web apps/web
COPY packages/shared packages/shared
EXPOSE 3000
# 0.0.0.0 so the dev server is reachable from outside the container.
CMD ["pnpm", "--filter", "@knowledge-capture/web", "dev", "--hostname", "0.0.0.0", "--port", "3000"]

# ---------------------------------------------------------------------------
FROM deps AS builder
COPY apps/web apps/web
COPY packages/shared packages/shared

# NEXT_PUBLIC_* values are inlined into the browser bundle at build time, so
# they are build args, not runtime env. Only public values belong here — never
# a service-role/secret key.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
# Browser-facing API URL: must be reachable from the user's browser (not the
# Compose-internal http://api:8000).
ARG NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
# Extension id for the "Connect Extension" tab; empty disables starting the flow from the website.
ARG NEXT_PUBLIC_EXTENSION_ID=
ENV NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL} \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=${NEXT_PUBLIC_SUPABASE_ANON_KEY} \
    NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_PUBLIC_EXTENSION_ID=${NEXT_PUBLIC_EXTENSION_ID}

RUN pnpm --filter @knowledge-capture/web build

# ---------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS production
WORKDIR /app
# HOSTNAME=0.0.0.0 makes the standalone server listen on all interfaces.
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000

# Standalone output mirrors the monorepo layout (server at apps/web/server.js).
# Static assets and public/ are not part of it and must be copied alongside.
# `node` is the unprivileged user shipped with the official Node image.
COPY --from=builder --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=node:node /app/apps/web/public ./apps/web/public

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
