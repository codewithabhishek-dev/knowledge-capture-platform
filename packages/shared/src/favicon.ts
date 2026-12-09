// Favicon URLs come from web pages, so they are untrusted. These helpers only ever produce a
// plain http(s) URL (no credentials, bounded length) and never fetch anything: the browser that
// shows the icon is the only thing that loads it. The same rules are enforced by the backend.

/** Matches the backend limit for `source_favicon_url`. */
export const MAX_FAVICON_URL_LENGTH = 2048;

/** The URL resolved against `base`, or null if it is not a safe http(s) URL. */
export function safeFaviconUrl(href: string, base?: string): string | null {
  const value = href.trim();
  if (!value) return null;
  try {
    const url = new URL(value, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null; // javascript:, data:, file:, ...
    if (url.username || url.password) return null;
    return url.href.length <= MAX_FAVICON_URL_LENGTH ? url.href : null;
  } catch {
    return null; // not a URL
  }
}

/** The first usable declaration, in the order given; relative ones resolve against `base`. */
export function pickDeclaredFavicon(hrefs: readonly string[], base: string): string | null {
  for (const href of hrefs) {
    const url = safeFaviconUrl(href, base);
    if (url) return url;
  }
  return null;
}

/** The conventional location browsers try when a page declares no icon. */
export function defaultFaviconUrl(pageUrl: string | null): string | null {
  if (!pageUrl) return null;
  return safeFaviconUrl("/favicon.ico", pageUrl);
}

/**
 * What to show for a capture: its stored icon (re-checked, since it is shown to the user), else
 * the conventional location on the source site, else null (the UI then shows its fallback icon).
 */
export function displayFaviconUrl(stored: string | null, sourceUrl: string | null): string | null {
  return (stored ? safeFaviconUrl(stored) : null) ?? defaultFaviconUrl(sourceUrl);
}
