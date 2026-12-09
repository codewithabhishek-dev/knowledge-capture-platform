// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A plain function (not vi.fn) delegates to a replaceable handler: vitest's call tracking reports a
// rejecting vi.fn as an unhandled error even though the query handles it.
const api = vi.hoisted(() => ({
  handler: (async () => undefined) as (path: string, init?: unknown) => Promise<unknown>,
  calls: [] as [string, unknown][],
}));
vi.mock("@/lib/api-request", () => ({
  apiRequest: (path: string, init?: unknown) => {
    api.calls.push([path, init]);
    return api.handler(path, init);
  },
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { ExtensionSettings } from "./extension-settings";

function renderSettings() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ExtensionSettings />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.calls.length = 0;
});
afterEach(cleanup);

describe("ExtensionSettings", () => {
  it("shows the backend's connected state with a Disconnect action and no instructions", async () => {
    api.handler = async () => ({ connected: true });
    renderSettings();

    expect(await screen.findByText("Connected")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Disconnect" })).toBeTruthy();
    expect(screen.queryByText(/right-click/i)).toBeNull();
  });

  it("shows Not connected with a Connect action", async () => {
    api.handler = async () => ({ connected: false });
    renderSettings();

    expect(await screen.findByText("Not connected")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect" })).toBeTruthy();
  });

  it("disconnects through the backend after confirmation and then shows Not connected", async () => {
    let connected = true;
    api.handler = async (path: string) => {
      if (path === "/extension/sessions/revoke") {
        connected = false;
        return { revoked_sessions: 1, cancelled_authorizations: 0 };
      }
      return { connected };
    };
    renderSettings();

    fireEvent.click(await screen.findByRole("button", { name: "Disconnect" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(Array.from(dialog.querySelectorAll("button")).find((b) => b.textContent === "Disconnect") as HTMLElement);

    await waitFor(() => expect(api.calls).toContainEqual(["/extension/sessions/revoke", { method: "POST" }]));
    expect(await screen.findByText("Not connected")).toBeTruthy();
  });

  it("keeps the dialog open and shows the error when disconnecting fails", async () => {
    api.handler = async (path: string) => {
      if (path === "/extension/sessions/revoke") throw new Error("Server unavailable");
      return { connected: true };
    };
    renderSettings();

    fireEvent.click(await screen.findByRole("button", { name: "Disconnect" }));
    const dialog = await screen.findByRole("alertdialog");
    const buttons = Array.from(dialog.querySelectorAll("button"));
    fireEvent.click(buttons.find((b) => b.textContent === "Disconnect") as HTMLElement);

    expect((await screen.findByRole("alert")).textContent).toBe("Server unavailable");
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });

  it("offers a retry when the status cannot be loaded", async () => {
    api.handler = async () => {
      throw new Error("down");
    };
    renderSettings();

    expect((await screen.findByRole("alert")).textContent).toMatch(/could not check/i);
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
