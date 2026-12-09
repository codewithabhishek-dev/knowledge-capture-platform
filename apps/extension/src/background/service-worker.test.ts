import { beforeEach, describe, expect, it, vi } from "vitest";

const captureApi = vi.hoisted(() => ({
  loadOrganization: vi.fn(),
  createCapture: vi.fn(),
  replaceCaptureTags: vi.fn(),
}));
vi.mock("./capture-api", () => captureApi);
vi.mock("./context-capture", () => ({
  SAVE_MENU_ID: "save-selection",
  notifyFailure: vi.fn(),
  registerContextMenu: vi.fn(),
  openCaptureWindow: vi.fn(),
}));
vi.mock("./auth", () => ({
  connectExtensionAccount: vi.fn(),
  disconnectExtensionAccount: vi.fn(),
  getExtensionSession: vi.fn(),
  webAppOrigin: () => "https://app.example.com",
}));

type Listener = (
  message: unknown,
  sender: { id?: string; url?: string },
  sendResponse: (reply: unknown) => void,
) => boolean;

const uuid = "11111111-1111-4111-8111-111111111111";
const trusted = { id: "ext-id", url: "chrome-extension://ext-id/popup/index.html" };
let listener: Listener;
let externalListener: (
  message: unknown,
  sender: { origin?: string },
  sendResponse: (reply: unknown) => void,
) => boolean;

beforeEach(async () => {
  vi.resetModules();
  Object.values(captureApi).forEach((mock) => mock.mockReset());
  vi.stubGlobal("chrome", {
    runtime: {
      id: "ext-id",
      getURL: () => "chrome-extension://ext-id/",
      onMessage: { addListener: (fn: Listener) => (listener = fn) },
      onMessageExternal: { addListener: (fn: typeof externalListener) => (externalListener = fn) },
      onInstalled: { addListener: vi.fn() },
      onStartup: { addListener: vi.fn() },
    },
    contextMenus: { onClicked: { addListener: vi.fn() } },
    storage: {
      local: { setAccessLevel: vi.fn(async () => undefined) },
      session: { setAccessLevel: vi.fn(async () => undefined) },
    },
  });
  await import("./service-worker");
});

describe("context menu click", () => {
  it("opens the capture window, ignores other menu items, and reports a failure without saving", async () => {
    const context = await import("./context-capture");
    const onClicked = vi.mocked(chrome.contextMenus.onClicked.addListener).mock.calls[0][0];
    const tab = { id: 1 } as chrome.tabs.Tab;

    vi.mocked(context.openCaptureWindow).mockResolvedValue(null);
    onClicked({ menuItemId: "other" } as chrome.contextMenus.OnClickData, tab);
    onClicked({ menuItemId: "save-selection" } as chrome.contextMenus.OnClickData, tab);
    await vi.waitFor(() => expect(context.openCaptureWindow).toHaveBeenCalledTimes(1));
    expect(context.notifyFailure).not.toHaveBeenCalled();

    vi.mocked(context.openCaptureWindow).mockResolvedValue("Select some text on the page first.");
    onClicked({ menuItemId: "save-selection" } as chrome.contextMenus.OnClickData, tab);
    await vi.waitFor(() => expect(context.notifyFailure).toHaveBeenCalledWith("Select some text on the page first."));
    expect(captureApi.createCapture).not.toHaveBeenCalled();
  });
});

describe("storage hardening", () => {
  it("restricts both storage areas to trusted contexts before any action", () => {
    expect(chrome.storage.local.setAccessLevel).toHaveBeenCalledWith({ accessLevel: "TRUSTED_CONTEXTS" });
    expect(chrome.storage.session.setAccessLevel).toHaveBeenCalledWith({ accessLevel: "TRUSTED_CONTEXTS" });
  });

  it("fails closed when Chrome refuses: no action runs and the error carries no internals", async () => {
    vi.resetModules();
    vi.mocked(chrome.storage.local.setAccessLevel).mockRejectedValue(new Error("unsupported: secret detail"));
    await import("./service-worker");
    const reply = (await send({ type: "LOAD_ORGANIZATION" })) as { error?: string; data?: unknown };
    expect(reply.data).toBeUndefined();
    expect(reply.error).toBe("The extension could not secure its storage, so it was disabled.");
    expect(captureApi.loadOrganization).not.toHaveBeenCalled();
  });
});

function send(message: unknown, sender = trusted): Promise<unknown> {
  return new Promise((resolve) => {
    const keepsOpen = listener(message, sender, resolve);
    if (!keepsOpen) resolve("not handled");
  });
}

describe("service worker capture messages", () => {
  it("ignores messages from web pages and other extensions", async () => {
    expect(await send({ type: "LOAD_ORGANIZATION" }, { id: "ext-id", url: "https://evil.example/" })).toBe("not handled");
    expect(await send({ type: "LOAD_ORGANIZATION" }, { id: "other", url: "chrome-extension://other/x.html" })).toBe("not handled");
    expect(captureApi.loadOrganization).not.toHaveBeenCalled();
  });

  it("replies with data from the capture API", async () => {
    captureApi.loadOrganization.mockResolvedValue({ workspaces: [], tags: [] });
    expect(await send({ type: "LOAD_ORGANIZATION" })).toEqual({ data: { workspaces: [], tags: [] } });
  });

  it("rejects a malformed capture before any API call", async () => {
    const reply = (await send({ type: "CREATE_CAPTURE", capture: { title: "x" } })) as { error?: string };
    expect(reply.error).toBeTruthy();
    expect(captureApi.createCapture).not.toHaveBeenCalled();
  });

  it("passes the complete tag set through, including an empty one", async () => {
    captureApi.replaceCaptureTags.mockResolvedValue([]);
    await send({ type: "SET_CAPTURE_TAGS", captureId: uuid, tagIds: [] });
    expect(captureApi.replaceCaptureTags).toHaveBeenCalledWith(uuid, []);
  });

  it("reports the HTTP status of a failed call so the popup can react", async () => {
    const { ExtensionApiError } = await import("./api");
    captureApi.loadOrganization.mockRejectedValue(new ExtensionApiError(401, "Connect your account to continue."));
    expect(await send({ type: "LOAD_ORGANIZATION" })).toEqual({ error: "Connect your account to continue.", status: 401 });
  });
});

describe("connect request from the website", () => {
  beforeEach(async () => {
    const auth = await import("./auth");
    vi.mocked(auth.connectExtensionAccount).mockReset();
  });

  it("starts the existing connect flow for the configured website origin only", async () => {
    const auth = await import("./auth");
    vi.mocked(auth.connectExtensionAccount).mockResolvedValue(undefined);
    vi.mocked(auth.getExtensionSession).mockResolvedValue({ user_id: "u1" } as never);
    const reply = vi.fn();

    expect(externalListener({ type: "AUTH_CONNECT" }, { origin: "https://app.example.com" }, reply)).toBe(true);
    await vi.waitFor(() => expect(reply).toHaveBeenCalled());

    // The website is already open, so the flow must not open the "connected" page in a new tab.
    expect(auth.connectExtensionAccount).toHaveBeenCalledTimes(1);
    expect(auth.connectExtensionAccount).toHaveBeenCalledWith({ openConnectedPage: false });
    expect(reply).toHaveBeenCalledWith({ data: { connected: true } });
  });

  it("ignores other origins and other message types", async () => {
    const auth = await import("./auth");
    const reply = vi.fn();

    expect(externalListener({ type: "AUTH_CONNECT" }, { origin: "https://evil.example.com" }, reply)).toBe(false);
    expect(externalListener({ type: "AUTH_DISCONNECT" }, { origin: "https://app.example.com" }, reply)).toBe(false);
    expect(externalListener({ type: "CREATE_CAPTURE" }, { origin: "https://app.example.com" }, reply)).toBe(false);

    expect(auth.connectExtensionAccount).not.toHaveBeenCalled();
    expect(reply).not.toHaveBeenCalled();
  });

  it("reports a failed connect without leaking details", async () => {
    const auth = await import("./auth");
    vi.mocked(auth.connectExtensionAccount).mockRejectedValue(new Error("Authorization was interrupted."));
    const reply = vi.fn();

    externalListener({ type: "AUTH_CONNECT" }, { origin: "https://app.example.com" }, reply);
    await vi.waitFor(() => expect(reply).toHaveBeenCalled());

    expect(reply).toHaveBeenCalledWith({ error: "Authorization was interrupted.", status: undefined });
  });
});
