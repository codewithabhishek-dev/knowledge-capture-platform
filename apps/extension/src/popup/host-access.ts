// Firefox does not always grant `host_permissions` at install, and the user can revoke them later;
// without the API origin every request fails like a network error. Chrome grants them at install,
// so there `contains` is true and nothing below changes behaviour.

function apiOriginPattern(): string {
  return `${new URL(import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1").origin}/*`;
}

/** Whether the extension may call the backend. Browsers without the permissions API always can. */
export async function hasApiHostAccess(): Promise<boolean> {
  if (typeof chrome.permissions?.contains !== "function") return true;
  try {
    return await chrome.permissions.contains({ origins: [apiOriginPattern()] });
  } catch {
    // Unknown is not "granted": show the grant screen, where a refusal is reported to the user.
    return false;
  }
}

/** Asks the browser to grant the API origin. Must be called straight from a click. */
export async function requestApiHostAccess(): Promise<boolean> {
  return chrome.permissions.request({ origins: [apiOriginPattern()] });
}
