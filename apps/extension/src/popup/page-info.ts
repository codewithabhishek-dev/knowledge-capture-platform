import { defaultFaviconUrl, pickDeclaredFavicon } from "@knowledge-capture/shared";

// Reads what the user selected on the active tab. Everything that comes back from a web page is
// untrusted input, so it is validated and bounded here before the popup uses it.

/** Mirror the backend limits (schemas/capture.py) so problems are caught before the request. */
export const MAX_TITLE_LENGTH = 500;
export const MAX_CONTENT_LENGTH = 1_000_000;
export const MAX_URL_LENGTH = 2048;

export interface PageInfo {
  url: string;
  title: string;
  /** The selected text, trimmed at both ends and otherwise exactly as selected. */
  selection: string;
  /** Serialized selected markup, when readable, used only to recover headings, lists and links. */
  selectionHtml?: string;
  /** The page's icon (declared, else /favicon.ico on its origin); null if the page address is unusable. */
  faviconUrl: string | null;
}

/** What the injected function reports; everything in it is untrusted page content. */
export interface PageReading {
  selection: string;
  selectionHtml?: string;
  title: string;
  url: string;
  /** Raw `href` values of the page's icon links, best first. */
  iconHrefs: string[];
  /** The page's base URL, which relative icon paths resolve against. */
  baseUrl: string;
}

export type PageReadResult =
  | { kind: "ok"; page: PageInfo }
  // The tab is not a normal web page (chrome://, the Web Store, a PDF viewer, a new tab...).
  | { kind: "unsupported"; message: string }
  // The page is a web page but the browser refused to run code in it.
  | { kind: "blocked"; message: string }
  | { kind: "failed"; message: string };

/** Runs inside the page (injected), so it must not reference anything outside itself. */
export function readSelectionInPage(): PageReading {
  const pageSelection = window.getSelection();
  let selection = pageSelection?.toString() ?? "";
  let selectionHtml = "";
  try {
    if (pageSelection?.rangeCount) {
      const container = document.createElement("div");
      container.appendChild(pageSelection.getRangeAt(0).cloneContents());
      // The serialized markup is used as parser input, never injected into the extension UI.
      if (container.innerHTML.length <= 1_000_000) selectionHtml = container.innerHTML;
    }
  } catch {
    selectionHtml = "";
  }
  if (!selection) {
    // Text selected inside an input or textarea is not part of window.getSelection().
    const field = document.activeElement;
    if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) {
      selection = field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0);
    }
  }

  // Reading the icon declarations is DOM-only (nothing is fetched) and must never break a capture.
  let iconHrefs: string[] = [];
  let baseUrl = location.href;
  try {
    baseUrl = document.baseURI || location.href;
    const hrefs = (selector: string) =>
      Array.from(document.querySelectorAll(selector), (link) => link.getAttribute("href") ?? "");
    // `rel~="icon"` also matches "shortcut icon". The touch icon is only a second choice.
    iconHrefs = [...hrefs('link[rel~="icon" i]'), ...hrefs('link[rel~="apple-touch-icon" i]')].slice(0, 20);
  } catch {
    iconHrefs = [];
  }
  return { selection, ...(selectionHtml ? { selectionHtml } : {}), title: document.title, url: location.href, iconHrefs, baseUrl };
}

function faviconFor(value: Record<string, unknown>, pageUrl: string): string | null {
  const hrefs = Array.isArray(value.iconHrefs) ? value.iconHrefs.filter((h): h is string => typeof h === "string") : [];
  const base = typeof value.baseUrl === "string" && isHttpUrl(value.baseUrl) ? value.baseUrl : pageUrl;
  return pickDeclaredFavicon(hrefs, base) ?? defaultFaviconUrl(pageUrl);
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Combines the page's answer with what the browser knows about the tab. */
export function parsePageInfo(raw: unknown, tab: { url?: string; title?: string }): PageInfo | null {
  const value = (raw ?? {}) as Record<string, unknown>;
  const url = typeof value.url === "string" && value.url ? value.url : (tab.url ?? "");
  if (!isHttpUrl(url)) return null;

  const selection = typeof value.selection === "string" ? value.selection.trim() : "";
  const selectionHtml = typeof value.selectionHtml === "string" && value.selectionHtml.length <= 1_000_000
    ? value.selectionHtml
    : undefined;
  const pageTitle = typeof value.title === "string" ? value.title.trim() : "";
  const title = pageTitle || tab.title?.trim() || new URL(url).hostname;
  return { url, title, selection, ...(selectionHtml ? { selectionHtml } : {}), faviconUrl: faviconFor(value, url) };
}

export async function readActivePage(): Promise<PageReadResult> {
  let tab: chrome.tabs.Tab | undefined;
  try {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  } catch {
    return { kind: "failed", message: "Could not find the current tab." };
  }
  return readTabPage(tab);
}

/**
 * Reads the selection of one tab. The popup passes the active tab; the context menu passes the tab
 * that was right-clicked, with `fallbackSelection` (Chrome's own selection text, which can lose
 * line breaks) used only when the page cannot be scripted.
 */
export async function readTabPage(tab: chrome.tabs.Tab | undefined, fallbackSelection = ""): Promise<PageReadResult> {
  if (!tab?.id) return { kind: "failed", message: "Could not find the current tab." };
  if (!tab.url || !isHttpUrl(tab.url)) {
    return { kind: "unsupported", message: "Knowledge Capture works on web pages (http and https). Open a page and select some text." };
  }

  let raw: unknown;
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: readSelectionInPage,
    });
    raw = result?.result;
  } catch {
    // Chrome refuses to inject into some pages (the Web Store, other extensions' pages, error pages).
    if (!fallbackSelection) return { kind: "blocked", message: "Chrome does not allow extensions to read this page." };
    raw = { selection: fallbackSelection };
  }

  const page = parsePageInfo(raw, tab);
  if (!page) return { kind: "failed", message: "Could not read this page's address." };
  return { kind: "ok", page };
}
