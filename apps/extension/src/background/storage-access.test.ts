import { afterEach, describe, expect, it, vi } from "vitest";
import { restrictStorageToTrustedContexts } from "./storage-access";

function stubChrome(options: {
  setAccessLevel: boolean;
  manifest?: Record<string, unknown>;
  failWith?: Error;
}) {
  const area = () => ({
    ...(options.setAccessLevel
      ? { setAccessLevel: vi.fn(async () => { if (options.failWith) throw options.failWith; }) }
      : {}),
  });
  const storage = { local: area(), session: area() };
  vi.stubGlobal("chrome", { storage, runtime: { getManifest: () => options.manifest ?? {} } });
  return storage;
}

afterEach(() => vi.unstubAllGlobals());

describe("restrictStorageToTrustedContexts", () => {
  it("restricts both areas where the browser supports it (Chrome)", async () => {
    const storage = stubChrome({ setAccessLevel: true });
    await restrictStorageToTrustedContexts();
    expect(storage.local.setAccessLevel).toHaveBeenCalledWith({ accessLevel: "TRUSTED_CONTEXTS" });
    expect(storage.session.setAccessLevel).toHaveBeenCalledWith({ accessLevel: "TRUSTED_CONTEXTS" });
  });

  it("fails closed when the browser refuses", async () => {
    stubChrome({ setAccessLevel: true, failWith: new Error("refused") });
    await expect(restrictStorageToTrustedContexts()).rejects.toThrow(/could not secure its storage/);
  });

  it("fails closed when the API is missing in a build that is not the Firefox build", async () => {
    stubChrome({ setAccessLevel: false, manifest: { manifest_version: 3 } });
    await expect(restrictStorageToTrustedContexts()).rejects.toThrow(/could not secure its storage/);
  });

  it("continues without the API only in the Firefox build, which has no content scripts", async () => {
    stubChrome({ setAccessLevel: false, manifest: { browser_specific_settings: { gecko: { id: "a@b.c" } } } });
    await expect(restrictStorageToTrustedContexts()).resolves.toBeUndefined();
  });

  it("fails closed in the Firefox build if a content script is ever declared", async () => {
    stubChrome({
      setAccessLevel: false,
      manifest: { browser_specific_settings: { gecko: { id: "a@b.c" } }, content_scripts: [{ matches: ["<all_urls>"] }] },
    });
    await expect(restrictStorageToTrustedContexts()).rejects.toThrow(/could not secure its storage/);
  });
});
