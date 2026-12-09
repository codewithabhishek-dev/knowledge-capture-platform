// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { EXTENSION_CONNECTED_FLAG } from "./connection-flag";
import { ExtensionConnected, NEXT_STEPS } from "./extension-connected";

afterEach(cleanup);
beforeEach(() => localStorage.clear());

it("confirms the connection, lists next steps and records it for the dashboard", () => {
  render(<ExtensionConnected />);
  expect(screen.getByRole("status").textContent).toBe("Chrome extension connected successfully!");
  expect(screen.getAllByRole("listitem")).toHaveLength(NEXT_STEPS.length);
  expect(screen.getByRole("link", { name: /Open your workspace/ }).getAttribute("href")).toBe("/app");
  expect(screen.getByRole("link", { name: /Open your library/ }).getAttribute("href")).toBe("/app/captures");
  expect(localStorage.getItem(EXTENSION_CONNECTED_FLAG)).toBe("1");
});

it("shows a reconnect dialog after an extension disconnect and clears the connected flag", async () => {
  localStorage.setItem(EXTENSION_CONNECTED_FLAG, "1");
  window.history.replaceState(null, "", "/app/extension-connected?disconnected=1");

  render(<ExtensionConnected />);

  expect(await screen.findByRole("dialog")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Extension disconnected" })).toBeTruthy();
  expect(screen.getByText(/open the Knowledge Capture extension from your browser toolbar/i)).toBeTruthy();
  expect(screen.getByRole("link", { name: "View reconnect steps" }).getAttribute("href"))
    .toBe("/app/settings?section=extension");
  await waitFor(() => expect(localStorage.getItem(EXTENSION_CONNECTED_FLAG)).toBeNull());
});
