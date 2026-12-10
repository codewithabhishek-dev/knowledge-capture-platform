// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));
const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: toastError } }));

import { ConnectExtensionTab } from "./connect-extension-tab";

const EXTENSION_ID = "a".repeat(32);
let sendMessage: ReturnType<typeof vi.fn>;

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ConnectExtensionTab />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_EXTENSION_ID", EXTENSION_ID);
  apiRequest.mockReset();
  toastError.mockReset();
  sendMessage = vi.fn();
  vi.stubGlobal("chrome", { runtime: { sendMessage } });
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("ConnectExtensionTab", () => {
  it("is hidden while the backend says the extension is connected", async () => {
    apiRequest.mockResolvedValue({ connected: true });
    renderTab();
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith("/extension/connection"));
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("is hidden when the status is unknown (signed out or API error)", async () => {
    apiRequest.mockRejectedValue(new Error("401"));
    renderTab();
    await waitFor(() => expect(apiRequest).toHaveBeenCalled());
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a blinking tab that stops on hover and keyboard focus, and only when motion is allowed", async () => {
    apiRequest.mockResolvedValue({ connected: false });
    renderTab();
    const button = await screen.findByRole("button", { name: /connect extension/i });
    expect(button.className).toContain("motion-safe:animate-connect-blink");
    expect(button.className).toContain("motion-safe:hover:animate-none");
    expect(button.className).toContain("motion-safe:focus-visible:animate-none");
  });

  it("starts the extension's connect flow, shows progress, then hides once the backend confirms", async () => {
    let connected = false;
    apiRequest.mockImplementation(async () => ({ connected }));
    sendMessage.mockImplementation((_id, _message, reply) => {
      connected = true;
      reply({ data: { connected: true } });
    });
    renderTab();

    fireEvent.click(await screen.findByRole("button", { name: /connect extension/i }));

    await waitFor(() => expect(sendMessage).toHaveBeenCalled());
    expect(sendMessage.mock.calls[0][0]).toBe(EXTENSION_ID);
    expect(sendMessage.mock.calls[0][1]).toEqual({ type: "AUTH_CONNECT" });
    await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
  });

  it("keeps the tab and reports the error when authorization fails or is cancelled", async () => {
    apiRequest.mockResolvedValue({ connected: false });
    sendMessage.mockImplementation((_id, _message, reply) => reply({ error: "Authorization was interrupted." }));
    renderTab();

    fireEvent.click(await screen.findByRole("button", { name: /connect extension/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Authorization was interrupted."));
    expect(await screen.findByRole("button", { name: /connect extension/i })).toBeTruthy();
  });

  it("explains when the extension cannot be reached", async () => {
    apiRequest.mockResolvedValue({ connected: false });
    vi.stubGlobal("chrome", undefined);
    renderTab();

    fireEvent.click(await screen.findByRole("button", { name: /connect extension/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringContaining("could not reach the extension")));
  });

  it("rechecks the backend after a disconnect shows up on return to the tab", async () => {
    apiRequest.mockResolvedValueOnce({ connected: true }).mockResolvedValue({ connected: false });
    renderTab();
    await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("button")).toBeNull();

    window.dispatchEvent(new Event("visibilitychange"));

    expect(await screen.findByRole("button", { name: /connect extension/i })).toBeTruthy();
  });
});
