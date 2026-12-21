import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasApiHostAccess, requestApiHostAccess } from "./host-access";

beforeEach(() => vi.stubEnv("VITE_API_URL", "https://api.example.com/api/v1"));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("host access", () => {
  it("is granted when the browser has no permissions API", async () => {
    vi.stubGlobal("chrome", {});
    await expect(hasApiHostAccess()).resolves.toBe(true);
  });

  it("asks about the API origin only, as a match pattern", async () => {
    const contains = vi.fn(async () => false);
    vi.stubGlobal("chrome", { permissions: { contains } });
    await expect(hasApiHostAccess()).resolves.toBe(false);
    expect(contains).toHaveBeenCalledWith({ origins: ["https://api.example.com/*"] });
  });

  it("treats a failing check as not granted rather than granted", async () => {
    vi.stubGlobal("chrome", { permissions: { contains: vi.fn(async () => { throw new Error("nope"); }) } });
    await expect(hasApiHostAccess()).resolves.toBe(false);
  });

  it("requests the same origin and reports the user's answer", async () => {
    const request = vi.fn(async () => true);
    vi.stubGlobal("chrome", { permissions: { request } });
    await expect(requestApiHostAccess()).resolves.toBe(true);
    expect(request).toHaveBeenCalledWith({ origins: ["https://api.example.com/*"] });
  });
});
