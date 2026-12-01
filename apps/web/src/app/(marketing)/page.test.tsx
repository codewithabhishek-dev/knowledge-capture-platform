// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import Home from "./page";

afterEach(cleanup);

describe("public landing page", () => {
  it("shows the product story, sections, and real authentication routes", () => {
    const { container } = render(<Home />);

    expect(screen.getByRole("heading", { name: /capture what matters.*keep knowledge within reach/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /keep the thought.*keep its context/i })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /a home for the ideas you find along the way/i })).toBeTruthy();
    expect(screen.getByText(/nothing is saved to your account/i)).toBeTruthy();
    expect(Array.from(container.querySelectorAll("main > section"), (section) => section.id)).toEqual([
      "home",
      "about",
      "how-it-works",
    ]);
    expect(screen.getAllByRole("link", { name: "Home" }).some((link) => link.getAttribute("href") === "#home")).toBe(true);
    expect(screen.getAllByRole("link", { name: "About" }).some((link) => link.getAttribute("href") === "#about")).toBe(true);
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
    expect(screen.getAllByRole("link", { name: "About" }).length).toBeGreaterThan(0);
  });

  it("keeps the product preview inside the how-it-works section", () => {
    render(<Home />);

    const howItWorks = document.getElementById("how-it-works");
    expect(howItWorks?.querySelector("#product-demo")).toBeTruthy();
    expect(screen.getByRole("heading", { name: /from a useful line to a library with context/i })).toBeTruthy();
  });
});
