import {
  PairingError,
  completePairing,
  connectExtensionAccount,
  disconnectExtensionAccount,
  getExtensionSession,
  preparePairing,
  webAppOrigin,
} from "./auth";
import { ExtensionApiError } from "./api";
import { createCapture, loadOrganization, replaceCaptureTags } from "./capture-api";
import { parseConnectAccount, parseNewCapture, parsePrepareConnect, parseTagSet } from "./messages";
import { restrictStorageToTrustedContexts } from "./storage-access";
import { SAVE_MENU_ID, notifyFailure, openCaptureWindow, registerContextMenu } from "./context-capture";

// Tokens live in storage that content scripts could otherwise read. If Chrome refuses to
// restrict it, fail closed: every action reports an error and no token is ever used.
const storageAccessReady = restrictStorageToTrustedContexts();
storageAccessReady.catch(() => undefined); // each action awaits it and reports the failure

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

// Messages from the website (only its own origin; see externally_connectable). They let the
// signed-in website pair this extension with its user without opening the popup:
//   CHECK_CONNECTION  who (if anyone) is the extension connected as
//   PREPARE_CONNECT   public PKCE half for the website's /extension/authorize call
//   CONNECT_ACCOUNT   the authorization code that call returned; the extension exchanges it
// No token ever crosses this channel, and the backend decides the user from the website session.
chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  if (sender.origin !== webAppOrigin()) return false;

  if (message?.type === "CHECK_CONNECTION") {
    void runTrustedAction(async () => {
      const session = await getExtensionSession();
      return session ? { connected: true, user_id: session.user_id } : { connected: false };
    }).then(sendResponse);
    return true;
  }

  if (message?.type === "PREPARE_CONNECT") {
    void runTrustedAction(async () => {
      const { userId, replace } = parsePrepareConnect(message);
      return preparePairing(userId, replace);
    }).then(sendResponse);
    return true;
  }

  if (message?.type === "CONNECT_ACCOUNT") {
    void runTrustedAction(async () => {
      const { code, state } = parseConnectAccount(message);
      await completePairing(code, state);
      return connectedStatus();
    }).then(sendResponse);
    return true;
  }

  return false;
});

async function connectAndReport() {
  await connectExtensionAccount();
  return connectedStatus();
}

async function connectedStatus() {
  const session = await getExtensionSession();
  return { connected: session !== null, user_id: session?.user_id };
}

async function runTrustedAction<T>(
  action: () => Promise<T>,
): Promise<{ data?: T; error?: string; status?: number; code?: string }> {
  try {
    await storageAccessReady;
    return { data: await action() };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "The extension request could not be completed.",
      // The popup shows the sign-in screen on 401 and a retry on network failure (0).
      status: error instanceof ExtensionApiError ? error.status : undefined,
      // Lets the website tell an account mismatch from a plain failure.
      code: error instanceof PairingError ? error.code : undefined,
    };
  }
}

function isTrustedExtensionPage(sender: chrome.runtime.MessageSender): boolean {
  const extensionRoot = chrome.runtime.getURL("");
  return sender.id === chrome.runtime.id && sender.url?.startsWith(extensionRoot) === true;
}
