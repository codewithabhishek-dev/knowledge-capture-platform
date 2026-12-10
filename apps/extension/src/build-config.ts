/** Build-time configuration for the extension (used by vite.config.ts, tested separately). */

export type BuildUrls = { apiUrl: string; webAppUrl: string };

// Local defaults exist only for development builds, so a release can never silently use them.
const DEVELOPMENT_DEFAULTS: BuildUrls = {
  apiUrl: "http://localhost:8000/api/v1",
  webAppUrl: "http://localhost:3000",
};

function parseUrl(name: string, value: string): URL {
  try {
    return new URL(value);
  } catch {
    throw new Error(`${name} is not a valid URL: ${value}`);
  }
}

/**
 * Production builds (`vite build`) must be given both public URLs, over https: the access
 * tokens travel to the API and the consent page, and the manifest grants access to that origin.
 * Development builds (`--mode development`) fall back to localhost and may use http.
 */
export function resolveBuildUrls(
  mode: string,
  env: Record<string, string | undefined>,
): BuildUrls {
  const isProduction = mode === "production";
  const resolved: BuildUrls = {
    apiUrl: env.VITE_API_URL || (isProduction ? "" : DEVELOPMENT_DEFAULTS.apiUrl),
    webAppUrl: env.VITE_WEB_APP_URL || (isProduction ? "" : DEVELOPMENT_DEFAULTS.webAppUrl),
  };

  for (const [name, value] of [
    ["VITE_API_URL", resolved.apiUrl],
    ["VITE_WEB_APP_URL", resolved.webAppUrl],
  ] as const) {
    if (!value) {
      throw new Error(`${name} must be set for a production build (see apps/extension/README.md).`);
    }
    const url = parseUrl(name, value);
    if (url.username || url.password) {
      throw new Error(`${name} must not contain credentials.`);
    }
    if (isProduction && url.protocol !== "https:") {
      throw new Error(`${name} must use https for a production build (got ${url.protocol}).`);
    }
    if (!isProduction && !["http:", "https:"].includes(url.protocol)) {
      throw new Error(`${name} must be an http(s) URL.`);
    }
  }
  return resolved;
}

type Manifest = { host_permissions?: string[] } & Record<string, unknown>;

/** The manifest's only host permission is the API origin the build was configured with. */
export function withApiHostPermission(manifest: Manifest, apiUrl: string): Manifest {
  return { ...manifest, host_permissions: [`${new URL(apiUrl).origin}/*`] };
}

/** Only the configured website may message the extension (to start the connect flow). */
export function withWebAppConnectable(manifest: Manifest, webAppUrl: string): Manifest {
  return { ...manifest, externally_connectable: { matches: [`${new URL(webAppUrl).origin}/*`] } };
}
