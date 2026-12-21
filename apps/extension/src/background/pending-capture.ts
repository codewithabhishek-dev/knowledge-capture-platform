import type { PageInfo } from "../popup/page-info";

// What the right-click menu hands to the capture window: the selection and where it came from.
// It goes through session storage (extension pages only, cleared when the browser closes), not
// the window's URL, so a long selection never has to fit in an address.
const KEY_PREFIX = "pendingCapture:";

export async function stashPendingCapture(page: PageInfo): Promise<string> {
  const id = crypto.randomUUID();
  await chrome.storage.session.set({ [KEY_PREFIX + id]: page });
  return id;
}

/** The stashed page, or null when the id is unknown (already saved/cancelled, or the browser restarted). */
export async function readPendingCapture(id: string): Promise<PageInfo | null> {
  const key = KEY_PREFIX + id;
  const value = (await chrome.storage.session.get(key))[key] as Partial<PageInfo> | undefined;
  if (!value || typeof value.url !== "string" || typeof value.title !== "string" || typeof value.selection !== "string") {
    return null;
  }
  return {
    url: value.url,
    title: value.title,
    selection: value.selection,
    // Without the markup a right-click capture would lose its headings, lists, links and code.
    ...(typeof value.selectionHtml === "string" ? { selectionHtml: value.selectionHtml } : {}),
    faviconUrl: typeof value.faviconUrl === "string" ? value.faviconUrl : null,
  };
}

export function discardPendingCapture(id: string): Promise<void> {
  return chrome.storage.session.remove(KEY_PREFIX + id);
}
