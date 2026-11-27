// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import Home from "./page";

afterEach(cleanup);

describe("public landing page", () => {
  it("explains the product and links to public auth routes", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { name: /capture what matters/i })
    ).toBeTruthy();
    expect(screen.getByText(/save useful text/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /select sample passage/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /get started with knowledge capture/i }).getAttribute("href"))
      .toBe("/auth/register");
    expect(
      screen.getAllByRole("link", { name: /sign in/i }).every(
        (link) => link.getAttribute("href") === "/auth/login"
      )
    ).toBe(true);
  });

  it("saves a selected passage to a workspace and shows it in the dashboard", async () => {
    render(<Home />);

    fireEvent.click(
      screen.getByRole("button", { name: /select sample passage to capture/i })
    );
    fireEvent.click(screen.getByRole("button", { name: "Backend Development" }));
    fireEvent.click(screen.getByRole("button", { name: /save capture/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Backend Development" })).toBeTruthy();
    });
    expect(screen.getByText(/capture saved to backend development/i)).toBeTruthy();
    expect(
      screen.getByText(/a useful idea is easier to revisit when it keeps the context/i)
    ).toBeTruthy();
    expect(screen.getAllByText(/fieldnotes\.example/i).length).toBeGreaterThan(0);
  });

  it("lets visitors switch workspace and replay the demo", async () => {
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: /select sample passage/i }));
    fireEvent.click(screen.getByRole("button", { name: /save capture/i }));
    await screen.findByRole("heading", { name: "AI & Machine Learning" });

    fireEvent.click(screen.getByRole("button", { name: /all captures/i }));
    expect(screen.getByRole("heading", { name: "All captures" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /useful resources/i }));
    expect(screen.getByRole("heading", { name: "Useful Resources" })).toBeTruthy();
    expect(screen.getByText(/no captures in this workspace yet/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /reset/i }));
    expect(screen.getByRole("button", { name: /select sample passage/i })).toBeTruthy();
  });
});
