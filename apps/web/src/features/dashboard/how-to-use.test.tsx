// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EXTENSION_CONNECTED_FLAG } from "@/features/extension/connection-flag";
import { HowToUse } from "./how-to-use";

afterEach(cleanup);
beforeEach(() => localStorage.clear());

const isOpen = () => screen.queryByText(/Step 1 — Capture/) !== null;

describe("HowToUse", () => {
  it("is open for a new user and offers to connect the extension", () => {
    render(<HowToUse hasCaptures={false} />);
    expect(isOpen()).toBe(true);
    expect(screen.getByText(/Step 2 — Organize/)).toBeTruthy();
    expect(screen.getByText(/Step 3 — Find later/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Connect the extension" }).getAttribute("href")).toBe("/app/settings?section=extension");
  });

  it("collapses by default once the user has captures and the extension is connected", () => {
    localStorage.setItem(EXTENSION_CONNECTED_FLAG, "1");
    render(<HowToUse hasCaptures />);
    expect(isOpen()).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /How to use KCP/ }));
    expect(isOpen()).toBe(true);
    expect(screen.getByRole("status").textContent).toMatch(/connected/);
    expect(screen.queryByRole("link", { name: "Connect the extension" })).toBeNull();
  });

  it("remembers a manual collapse", () => {
    const { unmount } = render(<HowToUse hasCaptures={false} />);
    fireEvent.click(screen.getByRole("button", { name: /How to use KCP/ }));
    expect(isOpen()).toBe(false);
    unmount();
    render(<HowToUse hasCaptures={false} />);
    expect(isOpen()).toBe(false);
  });
});
