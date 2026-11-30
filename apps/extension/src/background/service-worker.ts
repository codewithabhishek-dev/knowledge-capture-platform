import {
  connectExtensionAccount,
  disconnectExtensionAccount,
  getExtensionSession,
} from "./auth";

const storageAccessReady = Promise.all([
  chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }),
  chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }),
]);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!isTrustedExtensionPage(sender)) return false;

  if (message?.type === "PING") {
    sendResponse({ type: "PONG" });
    return false;
  }

  if (message?.type === "AUTH_STATUS") {
    void runTrustedAction(async () => {
      const session = await getExtensionSession();
      return session ? { connected: true, user_id: session.user_id } : { connected: false };
    }).then(sendResponse);
    return true;
  }

  if (message?.type === "AUTH_CONNECT") {
    void runTrustedAction(async () => {
      await connectExtensionAccount();
      const session = await getExtensionSession();
      return { connected: session !== null, user_id: session?.user_id };
    }).then(sendResponse);
    return true;
  }

  if (message?.type === "AUTH_DISCONNECT") {
    void runTrustedAction(async () => {
      await disconnectExtensionAccount();
      return { connected: false };
    }).then(sendResponse);
    return true;
  }

  return false;
});

async function runTrustedAction<T>(action: () => Promise<T>): Promise<{ data?: T; error?: string }> {
  try {
    await storageAccessReady;
    return { data: await action() };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "The extension request could not be completed.",
    };
  }
}

function isTrustedExtensionPage(sender: chrome.runtime.MessageSender): boolean {
  const extensionRoot = chrome.runtime.getURL("");
  return sender.id === chrome.runtime.id && sender.url?.startsWith(extensionRoot) === true;
}
