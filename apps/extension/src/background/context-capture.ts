import { stashPendingCapture } from "./pending-capture";
import { readTabPage } from "../popup/page-info";

export const SAVE_MENU_ID = "save-selection";
const NOTIFICATION_ICON = "icons/icon-128.png";
// Inner size of the capture window; matches the popup's 380 px width plus window chrome.
const WINDOW_SIZE = { width: 420, height: 680 };

// onInstalled and onStartup can fire close together; running registrations one after another
// keeps the menu to exactly one entry.
let registration: Promise<void> = Promise.resolve();

/** Idempotent: clears the extension's menu items first, so repeated calls never duplicate the entry. */
export function registerContextMenu(): Promise<void> {
  registration = registration.then(async () => {
    await chrome.contextMenus.removeAll();
    await new Promise<void>((resolve) => {
      chrome.contextMenus.create(
        { id: SAVE_MENU_ID, title: "Save to Knowledge Capture", contexts: ["selection"] },
        () => {
          void chrome.runtime.lastError; // read it so Chrome does not log an unchecked error
          resolve();
        },
      );
    });
  });
  return registration;
}

/**
 * Opens the capture window for the right-clicked selection. It never creates a capture: the
 * window is the same capture screen as the toolbar popup, and only its Save button saves.
 * (A window, not `chrome.action.openPopup()`: that needs a focused window and Chrome 127+, and
 * fails silently otherwise, while a window always opens.)
 * Returns an error message when there is nothing to capture.
 */
export async function openCaptureWindow(
  info: chrome.contextMenus.OnClickData,
  tab: chrome.tabs.Tab | undefined,
): Promise<string | null> {
  const result = await readTabPage(tab, info.selectionText);
  if (result.kind !== "ok") return result.message;
  if (!result.page.selection) return "Select some text on the page first.";

  const id = await stashPendingCapture(result.page);
  await chrome.windows.create({
    url: chrome.runtime.getURL(`popup/index.html?capture=${id}`),
    type: "popup",
    focused: true,
    ...WINDOW_SIZE,
  });
  return null;
}

/** Tells the user why the capture window did not open; a notification is only feedback. */
export async function notifyFailure(message: string): Promise<void> {
  try {
    await chrome.notifications.create({
      type: "basic",
      iconUrl: chrome.runtime.getURL(NOTIFICATION_ICON),
      title: "Could not open Knowledge Capture",
      message,
    });
  } catch {
    // Nothing more to do if notifications are unavailable.
  }
}
