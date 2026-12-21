import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAVE_MENU_ID, notifyFailure, openCaptureWindow, registerContextMenu } from "./context-capture";
import { readPendingCapture } from "./pending-capture";

const tab = { id: 7, url: "https://example.com/post", title: "A post" } as chrome.tabs.Tab;
const info = { menuItemId: SAVE_MENU_ID, selectionText: "fallback" } as chrome.contextMenus.OnClickData;
const selected = "line one\nline two ✓";
let executeScript: ReturnType<typeof vi.fn>;
let sessionData: Record<string, unknown>;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  sessionData = {};
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  executeScript = vi.fn(async () => [{ result: { selection: selected, title: "A post", url: tab.url } }]);
  vi.stubGlobal("chrome", {
    runtime: { getURL: (path: string) => `chrome-extension://id/${path}`, lastError: undefined },
    scripting: { executeScript },
    windows: { create: vi.fn(async () => ({ id: 1 })) },
    storage: {
      session: {
        set: vi.fn(async (values: Record<string, unknown>) => void Object.assign(sessionData, values)),
        get: vi.fn(async (key: string) => ({ [key]: sessionData[key] })),
        remove: vi.fn(async (key: string) => void delete sessionData[key]),
      },
    },
    contextMenus: {
      removeAll: vi.fn(async () => undefined),
      create: vi.fn((_item: unknown, done?: () => void) => done?.()),
    },
    notifications: { create: vi.fn(async () => "n") },
  });
});

describe("context menu registration", () => {
  it("clears before creating, so repeated registration leaves one selection-only entry", async () => {
    const calls: string[] = [];
    vi.mocked(chrome.contextMenus.removeAll).mockImplementation(async () => void calls.push("remove"));
    vi.mocked(chrome.contextMenus.create).mockImplementation(((_item: unknown, done?: () => void) => {
      calls.push("create");
      done?.();
    }) as never);
    await Promise.all([registerContextMenu(), registerContextMenu()]);
    expect(calls).toEqual(["remove", "create", "remove", "create"]);
    expect(chrome.contextMenus.create).toHaveBeenCalledWith(
      { id: SAVE_MENU_ID, title: "Save to Knowledge Capture", contexts: ["selection"] },
      expect.any(Function),
    );
  });
});

describe("openCaptureWindow", () => {
  it("opens the capture window with the selection, URL and title handed over exactly", async () => {
    expect(await openCaptureWindow(info, tab)).toBeNull();

    expect(chrome.windows.create).toHaveBeenCalledTimes(1);
    const { url, type } = vi.mocked(chrome.windows.create).mock.calls[0][0] as { url: string; type: string };
    expect(type).toBe("popup");
    const id = new URL(url).searchParams.get("capture") as string;
    expect(url).toContain("popup/index.html?capture=");
    expect(await readPendingCapture(id)).toEqual({
      url: tab.url,
      title: "A post",
      selection: selected,
      faviconUrl: "https://example.com/favicon.ico",
    });
  });

  it("never saves: no network request is made when the menu is clicked", async () => {
    await openCaptureWindow(info, tab);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not open a window for an empty selection or a restricted page", async () => {
    executeScript.mockResolvedValueOnce([{ result: { selection: "  ", title: "t", url: tab.url } }]);
    expect(await openCaptureWindow({ ...info, selectionText: "" }, tab)).toBeTruthy();
    expect(await openCaptureWindow(info, { ...tab, url: "chrome://extensions" } as chrome.tabs.Tab)).toBeTruthy();
    expect(chrome.windows.create).not.toHaveBeenCalled();
  });

  it("falls back to Chrome's selection text when the page cannot be scripted", async () => {
    // A blocked page refuses both the all-frames read and the top-frame retry.
    executeScript.mockRejectedValue(new Error("Cannot access"));
    await openCaptureWindow(info, tab);
    const { url } = vi.mocked(chrome.windows.create).mock.calls[0][0] as { url: string };
    expect((await readPendingCapture(new URL(url).searchParams.get("capture") as string))?.selection).toBe("fallback");
  });
});

describe("notifyFailure", () => {
  it("shows the reason and never throws when notifications fail", async () => {
    await notifyFailure("nope");
    expect(chrome.notifications.create).toHaveBeenCalledWith(expect.objectContaining({ message: "nope" }));
    vi.mocked(chrome.notifications.create).mockRejectedValueOnce(new Error("denied"));
    await expect(notifyFailure("x")).resolves.toBeUndefined();
  });
});
