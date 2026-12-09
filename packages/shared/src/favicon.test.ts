import { describe, expect, it } from "vitest";
import { defaultFaviconUrl, displayFaviconUrl, pickDeclaredFavicon, safeFaviconUrl } from "./favicon";

const page = "https://example.com/blog/post?id=1#top";

describe("safeFaviconUrl", () => {
  it("accepts absolute http(s) URLs", () => {
    expect(safeFaviconUrl("https://cdn.example.com/icon.png")).toBe("https://cdn.example.com/icon.png");
    expect(safeFaviconUrl("http://example.com/favicon.ico")).toBe("http://example.com/favicon.ico");
  });

  it("resolves relative and protocol-relative paths against the page", () => {
    expect(safeFaviconUrl("/static/icon.png", page)).toBe("https://example.com/static/icon.png");
    expect(safeFaviconUrl("icon.png", page)).toBe("https://example.com/blog/icon.png");
    expect(safeFaviconUrl("../icon.svg", page)).toBe("https://example.com/icon.svg");
    expect(safeFaviconUrl("//cdn.example.org/i.ico", page)).toBe("https://cdn.example.org/i.ico");
  });

  it.each([
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "file:///etc/passwd",
    "ftp://example.com/favicon.ico",
    "blob:https://example.com/x",
    "https://user:pw@example.com/favicon.ico",
    "https://exa mple.com/x",
    "",
    "   ",
  ])("rejects %j", (value) => {
    expect(safeFaviconUrl(value, page)).toBeNull();
  });

  it("rejects a relative URL when there is no page to resolve it against", () => {
    expect(safeFaviconUrl("/favicon.ico")).toBeNull();
  });

  it("rejects over-long URLs", () => {
    expect(safeFaviconUrl("https://example.com/" + "a".repeat(2048))).toBeNull();
  });
});

describe("pickDeclaredFavicon", () => {
  it("takes the first usable declaration when a page declares several", () => {
    expect(pickDeclaredFavicon(["", "javascript:x", "/a.png", "/b.png"], page)).toBe("https://example.com/a.png");
  });
  it("returns null when none is usable", () => {
    expect(pickDeclaredFavicon([], page)).toBeNull();
    expect(pickDeclaredFavicon(["data:,", "http://"], page)).toBeNull();
  });
});

describe("defaultFaviconUrl and displayFaviconUrl", () => {
  it("points at /favicon.ico on the page's own origin", () => {
    expect(defaultFaviconUrl(page)).toBe("https://example.com/favicon.ico");
    expect(defaultFaviconUrl("http://localhost:3000/x")).toBe("http://localhost:3000/favicon.ico");
  });
  it("has no default for a missing or invalid source", () => {
    expect(defaultFaviconUrl(null)).toBeNull();
    expect(defaultFaviconUrl("http://")).toBeNull();
    expect(defaultFaviconUrl("javascript:alert(1)")).toBeNull();
  });
  it("prefers the stored icon, ignores an unsafe stored one, and falls back to the default", () => {
    expect(displayFaviconUrl("https://cdn.example.com/i.png", page)).toBe("https://cdn.example.com/i.png");
    expect(displayFaviconUrl("javascript:alert(1)", page)).toBe("https://example.com/favicon.ico");
    expect(displayFaviconUrl(null, page)).toBe("https://example.com/favicon.ico");
    expect(displayFaviconUrl(null, null)).toBeNull();
  });
});
