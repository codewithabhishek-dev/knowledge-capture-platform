import { describe, expect, it } from "vitest";
import {
  DEVELOPMENT_FIREFOX_ADDON_ID,
  resolveBuildUrls,
  resolveFirefoxAddonId,
  withApiHostPermission,
  withBackgroundFor,
  withFirefoxSettings,
  withWebAppConnectable,
} from "./build-config";

const prod = { VITE_API_URL: "https://api.example.com/api/v1", VITE_WEB_APP_URL: "https://app.example.com" };

describe("resolveBuildUrls", () => {
  it("accepts https URLs for a production build", () => {
    expect(resolveBuildUrls("production", prod)).toEqual({
      apiUrl: prod.VITE_API_URL,
      webAppUrl: prod.VITE_WEB_APP_URL,
    });
  });

  it("refuses a production build without explicit URLs, never falling back to localhost", () => {
    expect(() => resolveBuildUrls("production", {})).toThrow(/VITE_API_URL must be set/);
    expect(() => resolveBuildUrls("production", { VITE_API_URL: prod.VITE_API_URL })).toThrow(/VITE_WEB_APP_URL must be set/);
  });

  it("refuses http, local and credentialed URLs in production", () => {
    expect(() => resolveBuildUrls("production", { ...prod, VITE_API_URL: "http://api.example.com" })).toThrow(/https/);
    expect(() => resolveBuildUrls("production", { ...prod, VITE_API_URL: "http://localhost:8000/api/v1" })).toThrow(/https/);
    expect(() => resolveBuildUrls("production", { ...prod, VITE_WEB_APP_URL: "https://u:p@app.example.com" })).toThrow(/credentials/);
    expect(() => resolveBuildUrls("production", { ...prod, VITE_API_URL: "not a url" })).toThrow(/valid URL/);
  });

  it("falls back to localhost only for development builds", () => {
    expect(resolveBuildUrls("development", {})).toEqual({
      apiUrl: "http://localhost:8000/api/v1",
      webAppUrl: "http://localhost:3000",
    });
    expect(() => resolveBuildUrls("development", { VITE_API_URL: "ftp://x" })).toThrow(/http/);
  });
});

describe("withApiHostPermission", () => {
  it("replaces every host permission with the API origin only", () => {
    const manifest = withApiHostPermission({ name: "x", host_permissions: ["http://localhost:8000/*"] }, "https://api.example.com/api/v1");
    expect(manifest).toEqual({ name: "x", host_permissions: ["https://api.example.com/*"] });
  });
});

describe("withWebAppConnectable", () => {
  it("lets only the website origin message the extension", () => {
    const manifest = withWebAppConnectable({ name: "x" }, "https://app.example.com/some/path");
    expect(manifest).toEqual({ name: "x", externally_connectable: { matches: ["https://app.example.com/*"] } });
  });
});

describe("withBackgroundFor", () => {
  const template = { name: "x", background: { service_worker: "background/service-worker.js", type: "module" } };

  it("keeps the service worker for Chrome", () => {
    expect(withBackgroundFor(template, "chrome")).toEqual(template);
  });

  it("uses background.scripts, not service_worker, for Firefox", () => {
    expect(withBackgroundFor(template, "firefox")).toEqual({
      name: "x",
      background: { scripts: ["background/service-worker.js"], type: "module" },
    });
  });

  it("refuses a template without a background entry", () => {
    expect(() => withBackgroundFor({ name: "x" }, "firefox")).toThrow(/background/);
  });
});

describe("resolveFirefoxAddonId", () => {
  it("uses the development placeholder only outside production", () => {
    expect(resolveFirefoxAddonId("development", {})).toBe(DEVELOPMENT_FIREFOX_ADDON_ID);
    expect(() => resolveFirefoxAddonId("production", {})).toThrow(/VITE_FIREFOX_ADDON_ID must be set/);
  });

  it("refuses the placeholder and malformed ids in a production build", () => {
    expect(() => resolveFirefoxAddonId("production", { VITE_FIREFOX_ADDON_ID: DEVELOPMENT_FIREFOX_ADDON_ID })).toThrow(
      /placeholder/,
    );
    expect(() => resolveFirefoxAddonId("production", { VITE_FIREFOX_ADDON_ID: "not an id" })).toThrow(/valid/);
    expect(() => resolveFirefoxAddonId("development", { VITE_FIREFOX_ADDON_ID: "*" })).toThrow(/valid/);
  });

  it("accepts a real id in either shape", () => {
    expect(resolveFirefoxAddonId("production", { VITE_FIREFOX_ADDON_ID: "capture@example.com" })).toBe("capture@example.com");
    const uuid = "{12345678-1234-4234-8234-123456789abc}";
    expect(resolveFirefoxAddonId("production", { VITE_FIREFOX_ADDON_ID: uuid })).toBe(uuid);
  });
});

describe("withFirefoxSettings", () => {
  it("adds the add-on id and drops externally_connectable, which Firefox does not support", () => {
    const manifest = withFirefoxSettings(
      { name: "x", externally_connectable: { matches: ["https://app.example.com/*"] } },
      "capture@example.com",
    );
    expect(manifest).toEqual({
      name: "x",
      browser_specific_settings: { gecko: { id: "capture@example.com", strict_min_version: "115.0" } },
    });
  });

  it("refuses to build when content scripts are declared", () => {
    expect(() => withFirefoxSettings({ content_scripts: [{ matches: ["<all_urls>"] }] }, "capture@example.com")).toThrow(
      /content scripts/,
    );
  });
});
