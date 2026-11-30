// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import Home from "./page";

afterEach(cleanup);

describe("public landing page", () => {
  it("shows the product story, sections, and real authentication routes", () => {
    render(<Home />);

    expect(screen.getByRole("heading", { name: /keep what matters.*find it when it counts/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /three small steps/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /useful wherever curiosity takes you/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /a few clear answers/i })).toBeTruthy();
    expect(screen.getByText(/does not save anything to your account/i)).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /get started/i }).every((link) => link.getAttribute("href") === "/auth/register")).toBe(true);
    expect(screen.getAllByRole("link", { name: /sign in/i }).every((link) => link.getAttribute("href") === "/auth/login")).toBe(true);
  });

  it("lets visitors preview saving a passage to a workspace", async () => {
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: /select sample passage to capture/i }));
    fireEvent.click(screen.getByRole("button", { name: "Backend Development" }));
    fireEvent.click(screen.getByRole("button", { name: /save capture/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Backend Development" })).toBeTruthy();
    });
    expect(screen.getByText(/capture saved to backend development/i)).toBeTruthy();
    expect(screen.getAllByText(/a useful idea is easier to revisit when it keeps the context/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/fieldnotes\.example/i).length).toBeGreaterThan(0);
  });

  it("switches preview views, explains current limitations, and opens mobile navigation", async () => {
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: /select sample passage/i }));
    fireEvent.click(screen.getByRole("button", { name: /save capture/i }));
    await screen.findByRole("heading", { name: "AI & Machine Learning" });
    fireEvent.click(screen.getByRole("button", { name: /all captures/i }));
    expect(screen.getByRole("heading", { name: "All captures" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /useful resources/i }));
    expect(screen.getByText(/no captures in this workspace yet/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /reset/i }));
    expect(screen.getByRole("button", { name: /select sample passage/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /open navigation/i }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "FAQ" }).length).toBeGreaterThan(0);
  });

  it("uses the FAQ accordion to clarify what is planned", async () => {
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: /is ai organization available/i }));
    expect(await screen.findByText(/future idea and is not part of the current product/i)).toBeTruthy();
  });
});
