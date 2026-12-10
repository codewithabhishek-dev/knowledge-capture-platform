import path from "node:path";
import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

// Public Supabase settings read by src/lib/supabase/client.ts. NEXT_PUBLIC_* values are
// inlined into the browser bundle at build time, so a production build without them
// would ship a bundle that fails in the browser. Not secrets: never list private keys here.
const REQUIRED_PUBLIC_BUILD_ENV = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_API_URL",
];

const nextConfig: NextConfig = {
  cacheComponents: false,
  partialPrefetching: false,
  transpilePackages: ["@knowledge-capture/shared"],
  // Docker: emit a self-contained server (.next/standalone) so the runtime image
  // needs no package manager or full node_modules.
  output: "standalone",
  // Monorepo root (two levels up from apps/web). File tracing must start here so
  // workspace packages and the hoisted pnpm store are included in the standalone output.
  outputFileTracingRoot: path.join(__dirname, "../.."),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

function assertPublicBuildEnv(): void {
  const missing = REQUIRED_PUBLIC_BUILD_ENV.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required build-time environment variables: ${missing.join(", ")}. ` +
        "Set them in apps/web/.env for local Next.js builds, or in the build environment " +
        "used for your deployment.",
    );
  }
}

// Only production builds are checked; `next dev` and tests keep working without Supabase.
export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) {
    assertPublicBuildEnv();
  }
  return nextConfig;
}
