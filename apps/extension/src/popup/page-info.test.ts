import { afterEach, describe, expect, it, vi } from "vitest";
import { parsePageInfo, readActivePage, readSelectionInPage } from "./page-info";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("parsePageInfo", () => {
  it("keeps the selection exactly, trimming only blank lines and trailing spaces at its ends, and reads title and url from the page", () => {
    const page = parsePageInfo(
      { selection: "  first line\n\n  second line  ", title: " Article ", url: "https://example.com/a?x=1#h" },
      { url: "https://tab.example/", title: "Tab title" },
    );
    expect(page).toEqual({
      url: "https://example.com/a?x=1#h",
      title: "Article",
      selection: "  first line\n\n  second line",
      faviconUrl: "https://example.com/favicon.ico",
    });
  });

  it("falls back to the tab's title and url, then to the host name, when the page gives none", () => {
    expect(parsePageInfo({ selection: "x", title: "", url: "" }, { url: "https://tab.example/p", title: "Tab" })?.title).toBe("Tab");
    expect(parsePageInfo({ selection: "x" }, { url: "https://tab.example/p" })).toMatchObject({
      title: "tab.example",
      url: "https://tab.example/p",
    });
  });

  it("returns an empty selection for missing or non-string selections", () => {
    expect(parsePageInfo({ title: "T", url: "https://a.example/" }, {})?.selection).toBe("");
    expect(parsePageInfo({ selection: 42, title: "T", url: "https://a.example/" }, {})?.selection).toBe("");
  });

  it("rejects non-http(s) and missing addresses", () => {
    expect(parsePageInfo({ selection: "x", url: "javascript:alert(1)" }, {})).toBeNull();
    expect(parsePageInfo({ selection: "x", url: "file:///etc/passwd" }, {})).toBeNull();
    expect(parsePageInfo(null, {})).toBeNull();
  });
});

describe("favicon extraction", () => {
  const url = "https://example.com/docs/page";
  const parse = (extra: Record<string, unknown>) => parsePageInfo({ selection: "x", title: "T", url, ...extra }, {})?.faviconUrl;

  it("uses the declared icon", () => {
    expect(parse({ iconHrefs: ["https://cdn.example.net/logo.png"], baseUrl: url })).toBe("https://cdn.example.net/logo.png");
  });
  it("resolves a relative icon path against the page's base URL", () => {
    expect(parse({ iconHrefs: ["/static/favicon.png"], baseUrl: url })).toBe("https://example.com/static/favicon.png");
    expect(parse({ iconHrefs: ["icon.png"], baseUrl: url })).toBe("https://example.com/docs/icon.png");
    // A <base href> changes what relative paths mean.
    expect(parse({ iconHrefs: ["icon.png"], baseUrl: "https://assets.example.org/v2/" })).toBe("https://assets.example.org/v2/icon.png");
  });
  it("takes the first usable of several declarations", () => {
    expect(parse({ iconHrefs: ["", "javascript:alert(1)", "/16.png", "/32.png"], baseUrl: url })).toBe("https://example.com/16.png");
  });
  it("falls back to /favicon.ico when nothing usable is declared", () => {
    for (const extra of [{}, { iconHrefs: [] }, { iconHrefs: ["data:image/png;base64,AAAA"] }, { iconHrefs: "bad" }, { iconHrefs: [1, null] }]) {
      expect(parse(extra)).toBe("https://example.com/favicon.ico");
    }
  });
  it("ignores an invalid base URL, and never lets a bad icon fail the page reading", () => {
    expect(parse({ iconHrefs: ["/a.png"], baseUrl: "javascript:x" })).toBe("https://example.com/a.png");
    expect(parsePageInfo({ selection: "x", title: "T", url, iconHrefs: ["http://"] }, {})).toMatchObject({ selection: "x" });
  });
  it("reads icon links from the page, touch icons last, and survives a DOM that throws", () => {
    const links = (selector: string) =>
      selector.includes("apple") ? [{ getAttribute: () => "/touch.png" }] : [{ getAttribute: () => "/a.ico" }, { getAttribute: () => null }];
    vi.stubGlobal("window", { getSelection: () => ({ toString: () => "s" }) });
    vi.stubGlobal("location", { href: url });
    vi.stubGlobal("document", { title: "T", activeElement: null, baseURI: "https://example.com/", querySelectorAll: links });
    expect(readSelectionInPage().iconHrefs).toEqual(["/a.ico", "", "/touch.png"]);
    vi.stubGlobal("document", { title: "T", activeElement: null, querySelectorAll: () => { throw new Error("boom"); } });
    expect(readSelectionInPage()).toMatchObject({ selection: "s", iconHrefs: [] });
  });
});

describe("readSelectionInPage", () => {
  it("reads the window selection, the title and the address", () => {
    vi.stubGlobal("window", { getSelection: () => ({ toString: () => "chosen" }) });
    vi.stubGlobal("document", { title: "Doc", activeElement: null });
    vi.stubGlobal("location", { href: "https://example.com/x" });
    // A page without icon links (or a DOM that cannot be queried) still yields a usable reading.
    expect(readSelectionInPage()).toEqual({
      selection: "chosen",
      title: "Doc",
      url: "https://example.com/x",
      iconHrefs: [],
      baseUrl: "https://example.com/x",
    });
  });

  it("reads text selected inside a textarea", () => {
    class FakeTextArea {
      value = "hello world";
      selectionStart = 6;
      selectionEnd = 11;
    }
    vi.stubGlobal("HTMLTextAreaElement", FakeTextArea);
    vi.stubGlobal("HTMLInputElement", class {});
    vi.stubGlobal("window", { getSelection: () => ({ toString: () => "" }) });
    vi.stubGlobal("document", { title: "T", activeElement: new FakeTextArea() });
    vi.stubGlobal("location", { href: "https://example.com/" });
    expect(readSelectionInPage().selection).toBe("world");
  });
});

describe("readActivePage", () => {
  function stubChrome(tab: unknown, run: () => Promise<unknown>) {
    vi.stubGlobal("chrome", {
      tabs: { query: vi.fn(async () => [tab]) },
      scripting: { executeScript: vi.fn(run) },
    });
  }

  it("returns the page for a normal web tab", async () => {
    stubChrome({ id: 7, url: "https://example.com/a", title: "Tab" }, async () => [
      { result: { selection: "text", title: "Page", url: "https://example.com/a", iconHrefs: ["/logo.svg"], baseUrl: "https://example.com/a" } },
    ]);
    expect(await readActivePage()).toEqual({
      kind: "ok",
      page: { url: "https://example.com/a", title: "Page", selection: "text", faviconUrl: "https://example.com/logo.svg" },
    });
  });

  it("reports browser pages as unsupported without trying to read them", async () => {
    stubChrome({ id: 1, url: "chrome://extensions" }, async () => {
      throw new Error("must not run");
    });
    expect((await readActivePage()).kind).toBe("unsupported");
    stubChrome({ id: 1, url: undefined }, async () => []);
    expect((await readActivePage()).kind).toBe("unsupported");
  });

  it("reports pages Chrome refuses to script as blocked", async () => {
    stubChrome({ id: 1, url: "https://chromewebstore.google.com/" }, async () => {
      throw new Error("Cannot access contents of the page");
    });
    expect((await readActivePage()).kind).toBe("blocked");
  });

  it("reports a missing tab", async () => {
    vi.stubGlobal("chrome", { tabs: { query: vi.fn(async () => []) } });
    expect((await readActivePage()).kind).toBe("failed");
  });
});
