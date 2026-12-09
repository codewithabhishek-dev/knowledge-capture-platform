// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { EXTENSION_CONNECTED_FLAG } from "./connection-flag";
import { ExtensionConnected, NEXT_STEPS } from "./extension-connected";

afterEach(cleanup);
beforeEach(() => localStorage.clear());

it("confirms the connection, lists next steps and records it for the dashboard", () => {
  render(<ExtensionConnected />);
  expect(screen.getByRole("status").textContent).toBe("Chrome extension connected successfully!");
  expect(screen.getAllByRole("listitem")).toHaveLength(NEXT_STEPS.length);
  expect(screen.getByRole("link", { name: /Go to dashboard/ }).getAttribute("href")).toBe("/app");
  expect(screen.getByRole("link", { name: /Open your library/ }).getAttribute("href")).toBe("/app/captures");
  expect(localStorage.getItem(EXTENSION_CONNECTED_FLAG)).toBe("1");
});
