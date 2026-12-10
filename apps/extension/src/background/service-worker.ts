import {
  connectExtensionAccount,
  disconnectExtensionAccount,
  getExtensionSession,
  webAppOrigin,
} from "./auth";
import { ExtensionApiError } from "./api";
import { createCapture, loadOrganization, replaceCaptureTags } from "./capture-api";
import { parseNewCapture, parseTagSet } from "./messages";
import { SAVE_MENU_ID, notifyFailure, openCaptureWindow, registerContextMenu } from "./context-capture";

// Tokens live in storage that content scripts could otherwise read. If Chrome refuses to
// restrict it, fail closed: every action reports an error and no token is ever used.
const storageAccessReady = restrictStorageToTrustedContexts();
storageAccessReady.catch(() => undefined); // each action awaits it and reports the failure

async function restrictStorageToTrustedContexts(): Promise<void> {
  try {
    await Promise.all([
      chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }),
      chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }),
    ]);
  } catch (error) {
    throw new Error("The extension could not secure its storage, so it was disabled.", { cause: error });
  }
}

// Listeners must be registered synchronously at the top level so Chrome can wake the worker for them.
chrome.runtime.onInstalled.addListener(() => void registerContextMenu());
chrome.runtime.onStartup.addListener(() => void registerContextMenu());

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== SAVE_MENU_ID) return;
  // Opens the capture window only; saving is the user's Save click inside it.
  void storageAccessReady
    .then(() => openCaptureWindow(info, tab))
    .catch(() => "The capture window could not be opened.")
    .then((failure) => (failure ? notifyFailure(failure) : undefined));
});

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
    void runTrustedAction(connectAndReport).then(sendResponse);
    return true;
  }

  if (message?.type === "AUTH_DISCONNECT") {
    void runTrustedAction(async () => {
      await disconnectExtensionAccount();
      return { connected: false };
    }).then(sendResponse);
    return true;
  }

  if (message?.type === "LOAD_ORGANIZATION") {
    void runTrustedAction(() => loadOrganization()).then(sendResponse);
    return true;
  }

  if (message?.type === "CREATE_CAPTURE") {
    void runTrustedAction(() => createCapture(parseNewCapture(message.capture))).then(sendResponse);
    return true;
  }

  if (message?.type === "SET_CAPTURE_TAGS") {
    void runTrustedAction(async () => {
      const { captureId, tagIds } = parseTagSet(message);
      return replaceCaptureTags(captureId, tagIds);
    }).then(sendResponse);
    return true;
  }

  return false;
});

// The website's "Connect Extension" button. It may only start the same connect flow the popup
// starts (the user still approves on the consent page); nothing else, and no token, is exposed.
chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  if (sender.origin !== webAppOrigin() || message?.type !== "AUTH_CONNECT") return false;
  void runTrustedAction(async () => ({
    connected: (await connectAndReport({ openConnectedPage: false })).connected,
  })).then(
    sendResponse,
  );
  return true;
});

async function connectAndReport(options?: { openConnectedPage: boolean }) {
  await connectExtensionAccount(options);
  const session = await getExtensionSession();
  return { connected: session !== null, user_id: session?.user_id };
}

async function runTrustedAction<T>(
  action: () => Promise<T>,
): Promise<{ data?: T; error?: string; status?: number }> {
  try {
    await storageAccessReady;
    return { data: await action() };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "The extension request could not be completed.",
      // The popup shows the sign-in screen on 401 and a retry on network failure (0).
      status: error instanceof ExtensionApiError ? error.status : undefined,
    };
  }
}

function isTrustedExtensionPage(sender: chrome.runtime.MessageSender): boolean {
  const extensionRoot = chrome.runtime.getURL("");
  return sender.id === chrome.runtime.id && sender.url?.startsWith(extensionRoot) === true;
}
