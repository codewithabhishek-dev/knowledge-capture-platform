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

export type BrowserTarget = "chrome" | "firefox";

type BackgroundManifest = { background?: { service_worker?: string; scripts?: string[]; type?: string } } & Record<string, unknown>;

/**
 * Chrome runs the background as a service worker; Firefox rejects `background.service_worker`
 * and needs `background.scripts` (an event page). Both load the same bundled file.
 */
export function withBackgroundFor(manifest: BackgroundManifest, browser: BrowserTarget): BackgroundManifest {
  const { service_worker: entry, type } = manifest.background ?? {};
  if (!entry) throw new Error("The manifest template has no background.service_worker entry.");
  if (browser === "chrome") return manifest;
  return { ...manifest, background: { scripts: [entry], ...(type ? { type } : {}) } };
}

// A development-only stand-in so a temporary Firefox install works without a registered add-on.
// It is not a real identity: a production Firefox build refuses it (set VITE_FIREFOX_ADDON_ID).
export const DEVELOPMENT_FIREFOX_ADDON_ID = "knowledge-capture-dev@example.invalid";

// Mirrors the backend's Firefox client id shape (core/extension_clients.py): "name@domain" or "{uuid}".
const FIREFOX_ADDON_ID =
  /^(?:[A-Za-z0-9._+-]{1,40}@[A-Za-z0-9.-]{1,23}|\{[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}\})$/;

export function resolveFirefoxAddonId(mode: string, env: Record<string, string | undefined>): string {
  const isProduction = mode === "production";
  const id = env.VITE_FIREFOX_ADDON_ID || (isProduction ? "" : DEVELOPMENT_FIREFOX_ADDON_ID);
  if (!id) {
    throw new Error("VITE_FIREFOX_ADDON_ID must be set for a production Firefox build (see apps/extension/README.md).");
  }
  if (!FIREFOX_ADDON_ID.test(id)) {
    throw new Error(`VITE_FIREFOX_ADDON_ID is not a valid Firefox add-on id: ${id}`);
  }
  if (isProduction && id === DEVELOPMENT_FIREFOX_ADDON_ID) {
    throw new Error("The development placeholder add-on id cannot be used in a production Firefox build.");
  }
  return id;
}

/**
 * Firefox-only manifest settings. Firefox needs an explicit add-on id (it also derives the sign-in
 * redirect URL from it), has no `externally_connectable` (the website cannot message the extension,
 * so connecting happens from the popup), and the build refuses content scripts: without
 * `setAccessLevel`, the storage hardening relies on there being no script in web pages.
 */
export function withFirefoxSettings(manifest: Manifest, addonId: string): Manifest {
  if (Array.isArray(manifest.content_scripts) && manifest.content_scripts.length > 0) {
    throw new Error("The Firefox build refuses content scripts: its storage isolation relies on having none.");
  }
  const { externally_connectable: _unsupported, ...rest } = manifest;
  return {
    ...rest,
    // 115 is where storage.session exists, and the module background needs 112.
    browser_specific_settings: { gecko: { id: addonId, strict_min_version: "115.0" } },
  };
}
