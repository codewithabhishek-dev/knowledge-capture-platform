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
  /** The selected text, exactly as selected apart from `trimSelection` at both ends. */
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

/**
 * Trims a selection without rewriting it: blank lines and trailing spaces at the ends go, and
 * so does leading indentation of a single-line selection. The indentation of a multi-line
 * selection is kept, because it is meaningful (code, nested lists).
 */
export function trimSelection(value: string): string {
  const withoutBlankLines = value.replace(/^(?:[ \t]*\r?\n)+/, "").trimEnd();
  return withoutBlankLines.includes("\n") ? withoutBlankLines : withoutBlankLines.trimStart();
}

/** Runs inside the page (injected), so it must not reference anything outside itself. */
export function readSelectionInPage(): PageReading {
  const pageSelection = window.getSelection();
  let selection = pageSelection?.toString() ?? "";
  let selectionHtml = "";
  try {
    const container = document.createElement("div");
    // Firefox selects table cells as one range each, so every range is read, not only the first.
    for (let index = 0; pageSelection && index < pageSelection.rangeCount; index++) {
      const range = pageSelection.getRangeAt(index);
      let fragment: Node = range.cloneContents();
      // cloneContents() drops the ancestors of a partial selection. Without them a selection
      // inside <pre>/<code>/<a> loses its meaning, and loose <li>/<td> elements are discarded
      // by the HTML parser. Re-create just those ancestors as empty shells (the markup is only
      // parsed as data later, never rendered), not the surrounding page structure.
      const inlineShells = new Set(["PRE", "CODE", "A"]);
      const structureShells = new Set(["UL", "OL", "TABLE", "TBODY", "THEAD", "TFOOT", "TR"]);
      let ancestor: Node | null = range.commonAncestorContainer;
      if (ancestor.nodeType !== Node.ELEMENT_NODE) ancestor = ancestor.parentElement;
      // List and table shells matter only while they directly enclose the range: once any
      // other element has been passed, an outer list or table is just page context.
      let directlyInStructure = true;
      while (ancestor instanceof Element && ancestor !== document.body && ancestor !== document.documentElement) {
        const isStructure = structureShells.has(ancestor.tagName);
        if (!isStructure) directlyInStructure = false;
        if (inlineShells.has(ancestor.tagName) || (directlyInStructure && isStructure)) {
          const shell = ancestor.cloneNode(false);
          shell.appendChild(fragment);
          fragment = shell;
        }
        ancestor = ancestor.parentElement;
      }
      container.appendChild(fragment);
    }
    // Links become absolute here, where the page's own base URL is known.
    for (const link of Array.from(container.querySelectorAll("a[href]"))) {
      const href = link.getAttribute("href") ?? "";
      try {
        link.setAttribute("href", new URL(href, document.baseURI).href);
      } catch {
        link.removeAttribute("href");
      }
    }
    // The serialized markup is used as parser input, never injected into the extension UI.
    if (container.innerHTML.length <= 1_000_000) selectionHtml = container.innerHTML;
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

  const selection = typeof value.selection === "string" ? trimSelection(value.selection) : "";
  const selectionHtml = typeof value.selectionHtml === "string" && value.selectionHtml.length <= 1_000_000
    ? value.selectionHtml
    : undefined;
  const pageTitle = typeof value.title === "string" ? value.title.trim() : "";
  const title = pageTitle || tab.title?.trim() || new URL(url).hostname;
  return { url, title, selection, ...(selectionHtml ? { selectionHtml } : {}), faviconUrl: faviconFor(value, url) };
}

/**
 * The selection can live in an iframe (embedded documents, editors, web apps), where the top
 * frame's getSelection() is empty. Every frame is read; page facts (title, address, icons) come
 * from the top frame and the selection from the first frame that has one. If the browser will
 * not script every frame, the top frame alone is read.
 */
async function readSelectionFromFrames(tabId: number): Promise<unknown> {
  let results: chrome.scripting.InjectionResult[];
  try {
    results = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: readSelectionInPage });
  } catch {
    results = await chrome.scripting.executeScript({ target: { tabId }, func: readSelectionInPage });
  }
  const readings = results.map((entry) => ({ frameId: entry.frameId, reading: entry.result as Partial<PageReading> | undefined }));
  const top = readings.find((entry) => entry.frameId === 0)?.reading ?? readings[0]?.reading;
  const withSelection =
    top?.selection?.trim() ? top : readings.find((entry) => entry.reading?.selection?.trim())?.reading;
  if (!top || !withSelection) return top;
  return { ...top, selection: withSelection.selection, selectionHtml: withSelection.selectionHtml };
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
    raw = await readSelectionFromFrames(tab.id);
  } catch {
    // Chrome refuses to inject into some pages (the Web Store, other extensions' pages, error pages).
    if (!fallbackSelection) return { kind: "blocked", message: "Chrome does not allow extensions to read this page." };
    raw = { selection: fallbackSelection };
  }

  const page = parsePageInfo(raw, tab);
  if (!page) return { kind: "failed", message: "Could not read this page's address." };
  return { kind: "ok", page };
}
