// The website asks the installed extension to run its own connect flow (PKCE and token storage
// stay in the extension's service worker). The extension only accepts this message from the
// website origin it was built for (`externally_connectable`).

// Chrome extension ids are 32 letters a-p; a wrong id would only message nothing, but fail early.
const EXTENSION_ID_PATTERN = /^[a-p]{32}$/;

type ExtensionReply = { data?: { connected: boolean }; error?: string };

type ChromeRuntime = {
  lastError?: { message?: string };
  sendMessage(id: string, message: unknown, callback: (reply?: ExtensionReply) => void): void;
};

export const EXTENSION_UNREACHABLE_MESSAGE =
  "We could not reach the extension. Make sure it is installed in this Chrome profile, or open it from the toolbar and choose Connect.";

/** Resolves once the extension finished connecting; rejects with a readable message otherwise. */
export function requestExtensionConnect(): Promise<void> {
  const extensionId = process.env.NEXT_PUBLIC_EXTENSION_ID ?? "";
  const runtime = (window as { chrome?: { runtime?: ChromeRuntime } }).chrome?.runtime;
  if (!runtime?.sendMessage || !EXTENSION_ID_PATTERN.test(extensionId)) {
    return Promise.reject(new Error(EXTENSION_UNREACHABLE_MESSAGE));
  }

  return new Promise((resolve, reject) => {
    runtime.sendMessage(extensionId, { type: "AUTH_CONNECT" }, (reply) => {
      if (runtime.lastError || !reply) return reject(new Error(EXTENSION_UNREACHABLE_MESSAGE));
      if (reply.error) return reject(new Error(reply.error));
      if (!reply.data?.connected) return reject(new Error("The extension was not connected."));
      resolve();
    });
  });
}
