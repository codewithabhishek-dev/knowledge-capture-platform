// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const WEBSITE_USER = "11111111-1111-4111-8111-111111111111";
const OTHER_USER = "22222222-2222-4222-8222-222222222222";
vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: WEBSITE_USER } } }, error: null }) },
  }),
}));

import { ConnectExtensionTab } from "./connect-extension-tab";

const EXTENSION_ID = "a".repeat(32);
const CODE = "K".repeat(43);
const STATE = "S".repeat(43);
const PAIRING = { client_id: EXTENSION_ID, redirect_uri: "https://x.chromiumapp.org/", code_challenge: "C".repeat(43), state: STATE };

type Message = { type: string; [key: string]: unknown };
type Reply = (reply?: unknown) => void;
let sendMessage: ReturnType<typeof vi.fn>;
let extensionUser: string | null; // who the simulated extension is connected as
let backendConnected: boolean;

/** A tiny stand-in for the extension's external-message handler. */
function installExtension(overrides: Partial<Record<string, (message: Message, reply: Reply) => void>> = {}) {
  sendMessage = vi.fn((_id: string, message: Message, reply: Reply) => {
    const custom = overrides[message.type];
    if (custom) return custom(message, reply);
    if (message.type === "CHECK_CONNECTION") {
      return reply({ data: extensionUser ? { connected: true, user_id: extensionUser } : { connected: false } });
    }
    if (message.type === "PREPARE_CONNECT") {
      if (extensionUser && extensionUser !== message.userId && !message.replace) {
        return reply({ error: "different account", code: "account_mismatch" });
      }
      return reply({ data: PAIRING });
    }
    if (message.type === "CONNECT_ACCOUNT") {
      extensionUser = WEBSITE_USER;
      backendConnected = true;
      return reply({ data: { connected: true, user_id: WEBSITE_USER } });
    }
  });
  vi.stubGlobal("chrome", { runtime: { sendMessage } });
}

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ConnectExtensionTab />
    </QueryClientProvider>,
  );
}

const types = () => sendMessage.mock.calls.map((call) => (call[1] as Message).type);

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_EXTENSION_ID", EXTENSION_ID);
  extensionUser = null;
  backendConnected = false;
  apiRequest.mockReset();
  apiRequest.mockImplementation(async (path: string) =>
    path === "/extension/authorize" ? { authorization_code: CODE } : { connected: backendConnected },
  );
  toast.error.mockReset();
  toast.success.mockReset();
  installExtension();
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("ConnectExtensionTab", () => {
  it("is hidden when the extension is connected to the signed-in user", async () => {
    extensionUser = WEBSITE_USER;
    backendConnected = true;
    renderTab();
    await waitFor(() => expect(sendMessage).toHaveBeenCalled());
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/extension/connection"));
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a blinking tab that stops on hover and keyboard focus, and only when motion is allowed", async () => {
    renderTab();
    const button = await screen.findByRole("button", { name: /connect extension/i });
    expect(button.className).toContain("motion-safe:animate-connect-blink");
    expect(button.className).toContain("motion-safe:hover:animate-none");
    expect(button.className).toContain("motion-safe:focus-visible:animate-none");
  });

  it("pairs automatically on click: prepare, backend authorization code, then connect, with no popup", async () => {
    renderTab();

    fireEvent.click(await screen.findByRole("button", { name: /connect extension/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Extension connected"));
    expect(types().filter((type) => type !== "CHECK_CONNECTION")).toEqual(["PREPARE_CONNECT", "CONNECT_ACCOUNT"]);
    const prepare = sendMessage.mock.calls.find((call) => call[1].type === "PREPARE_CONNECT")![1];
    expect(prepare).toEqual({ type: "PREPARE_CONNECT", userId: WEBSITE_USER, replace: false });
    const connectCall = sendMessage.mock.calls.find((call) => call[1].type === "CONNECT_ACCOUNT")![1];
    expect(connectCall).toEqual({ type: "CONNECT_ACCOUNT", code: CODE, state: STATE });
    expect(apiRequest).toHaveBeenCalledWith("/extension/authorize", {
      method: "POST",
      body: { ...PAIRING, response_type: "code", code_challenge_method: "S256" },
    });
    await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
  });

  it("keeps the tab and shows the error when the extension fails to connect", async () => {
    installExtension({ CONNECT_ACCOUNT: (_m, reply) => reply({ error: "The connection request expired. Please try again." }) });
    renderTab();

    fireEvent.click(await screen.findByRole("button", { name: /connect extension/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The connection request expired. Please try again."));
    expect(await screen.findByRole("button", { name: /connect extension/i })).toBeTruthy();
  });

  it("shows the backend's refusal when it will not issue a pairing code", async () => {
    apiRequest.mockImplementation(async (path: string) => {
      if (path === "/extension/authorize") throw new Error("Too many requests");
      return { connected: false };
    });
    renderTab();

    fireEvent.click(await screen.findByRole("button", { name: /connect extension/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Too many requests"));
    expect(types()).not.toContain("CONNECT_ACCOUNT");
  });

  it("offers to install when the extension cannot be reached and none is connected, then recovers on Check again", async () => {
    vi.stubEnv("NEXT_PUBLIC_EXTENSION_STORE_URL", "https://chromewebstore.google.com/detail/example");
    vi.stubGlobal("chrome", undefined);
    renderTab();

    const install = await screen.findByRole("link", { name: /install extension/i });
    expect(install.getAttribute("href")).toBe("https://chromewebstore.google.com/detail/example");

    installExtension();
    fireEvent.click(screen.getByRole("button", { name: /check again/i }));

    expect(await screen.findByRole("button", { name: /connect extension/i })).toBeTruthy();
  });

  it("does not invent a store link when none is configured", async () => {
    vi.stubGlobal("chrome", undefined);
    renderTab();
    expect(await screen.findByRole("button", { name: /extension not detected/i })).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("stays hidden when the extension is unreachable here but connected elsewhere", async () => {
    backendConnected = true;
    vi.stubGlobal("chrome", undefined);
    renderTab();
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/extension/connection"));
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("does not treat a communication failure as 'not installed'", async () => {
    installExtension({ CHECK_CONNECTION: (_m, reply) => reply({ error: "storage is not available" }) });
    renderTab();
    expect(await screen.findByRole("button", { name: /extension check failed/i })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /install/i })).toBeNull();
  });

  it("asks before replacing another account, and only then sends replace", async () => {
    extensionUser = OTHER_USER;
    backendConnected = true;
    renderTab();

    fireEvent.click(await screen.findByRole("button", { name: /switch extension account/i }));
    expect(await screen.findByText(/replace the connected account/i)).toBeTruthy();
    expect(types()).not.toContain("PREPARE_CONNECT");

    fireEvent.click(screen.getByRole("button", { name: /^switch account$/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Extension connected"));
    const prepare = sendMessage.mock.calls.find((call) => call[1].type === "PREPARE_CONNECT")![1];
    expect(prepare.replace).toBe(true);
  });

  it("leaves the other account alone when the switch is cancelled", async () => {
    extensionUser = OTHER_USER;
    renderTab();

    fireEvent.click(await screen.findByRole("button", { name: /switch extension account/i }));
    fireEvent.click(await screen.findByRole("button", { name: /cancel/i }));

    expect(types()).not.toContain("PREPARE_CONNECT");
    expect(types()).not.toContain("CONNECT_ACCOUNT");
  });

  it("reconnects automatically after a disconnect shows up on return to the tab", async () => {
    extensionUser = WEBSITE_USER;
    backendConnected = true;
    renderTab();
    await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("button")).toBeNull();

    extensionUser = null; // disconnected from the website or the popup
    backendConnected = false;
    window.dispatchEvent(new Event("visibilitychange"));

    fireEvent.click(await screen.findByRole("button", { name: /connect extension/i }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });
});
