/**
 * Keeps the token storage away from content scripts. Browsers differ:
 * - Chrome-family browsers have `storage.*.setAccessLevel`. It is required there: if it is missing
 *   or refused, this throws and the extension fails closed (nothing ever uses a token).
 * - Firefox has no such API. Its extension storage is private to the extension (web pages cannot
 *   reach it) and the Firefox build refuses content scripts, so there is nothing to restrict.
 *   That exemption applies only to a build whose manifest declares a Firefox add-on id, and only
 *   while the manifest still declares no content scripts.
 */
export async function restrictStorageToTrustedContexts(): Promise<void> {
  try {
    await Promise.all(
      [chrome.storage.local, chrome.storage.session].map((area) => restrictArea(area)),
    );
  } catch (error) {
    throw new Error("The extension could not secure its storage, so it was disabled.", { cause: error });
  }
}

async function restrictArea(area: chrome.storage.StorageArea): Promise<void> {
  if (typeof area.setAccessLevel === "function") {
    await area.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
    return;
  }
  if (!isIsolatedWithoutAccessLevel()) {
    throw new Error("This browser cannot restrict extension storage to trusted contexts.");
  }
}

function isIsolatedWithoutAccessLevel(): boolean {
  const manifest = chrome.runtime.getManifest() as {
    browser_specific_settings?: { gecko?: unknown };
    content_scripts?: unknown[];
  };
  return manifest.browser_specific_settings?.gecko !== undefined && !manifest.content_scripts?.length;
}
