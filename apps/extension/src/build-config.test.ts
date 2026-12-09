import { describe, expect, it } from "vitest";
import { resolveBuildUrls, withApiHostPermission, withWebAppConnectable } from "./build-config";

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
