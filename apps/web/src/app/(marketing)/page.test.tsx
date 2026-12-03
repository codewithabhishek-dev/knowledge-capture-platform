// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

  it("lets visitors step through the hero library preview and change a capture status", async () => {
    render(<Home />);

    const preview = screen.getByRole("group", { name: /interactive preview of the capture library/i });
    expect(screen.getByRole("region", { name: "Capture details" }).textContent).toContain("CAP-142");

    fireEvent.keyDown(preview, { key: "ArrowDown" });
    // The detail pane swaps items after its exit animation finishes.
    await screen.findByRole("heading", { name: /idempotency keys/i });
    fireEvent.click(screen.getByRole("button", { name: /status: reading/i }));
    expect(await screen.findByRole("button", { name: /status: in review/i })).toBeTruthy();
  });

  it("clears the unread dot, filters the list, and toggles star and sub-items in the hero preview", async () => {
    render(<Home />);

    const list = screen.getByRole("region", { name: /library captures/i });
    expect(within(list).getAllByLabelText("Unread")).toHaveLength(3);
    fireEvent.click(within(list).getByRole("button", { name: /CAP-139/ }));
    expect(within(list).getAllByLabelText("Unread")).toHaveLength(2);

    fireEvent.click(within(list).getByRole("button", { name: "Priority" }));
    expect(within(list).queryByRole("button", { name: /CAP-127/ })).toBeNull();
    fireEvent.click(within(list).getByRole("button", { name: /CAP-139/ }));

    fireEvent.click(await screen.findByRole("button", { name: /add to starred/i }));
    expect(screen.getByRole("button", { name: /remove from starred/i })).toBeTruthy();

    const subItem = await screen.findByRole("checkbox", { name: /note the key format/i });
    expect(subItem.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(subItem);
    expect(subItem.getAttribute("aria-checked")).toBe("false");
  });

  it("jumps to a capture from the hero command palette and adds a comment", async () => {
    render(<Home />);

    fireEvent.click(screen.getAllByRole("button", { name: /search captures/i })[0]);
    const search = screen.getByRole("combobox");
    fireEvent.change(search, { target: { value: "retrieval" } });
    fireEvent.keyDown(search, { key: "Enter" });
    await waitFor(() => {
      expect(screen.getByRole("region", { name: "Capture details" }).textContent).toContain("CAP-131");
    });
    expect(screen.queryByRole("dialog")).toBeNull();

    const comment = screen.getByRole("textbox", { name: /add a quick comment/i });
    fireEvent.change(comment, { target: { value: "Worth sharing" } });
    fireEvent.submit(comment.closest("form") as HTMLFormElement);
    expect(await screen.findByText("Worth sharing")).toBeTruthy();
    expect(screen.getByText("Just now")).toBeTruthy();
  });

  it("opens the hero command palette with Ctrl+K or Cmd+K from anywhere on the page", async () => {
    render(<Home />);

    // The shortcut must work without first focusing the preview.
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
    expect(await screen.findByRole("dialog", { name: /command palette/i })).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.keyDown(document.body, { key: "k", metaKey: true });
    expect(await screen.findByRole("dialog", { name: /command palette/i })).toBeTruthy();
  });

  it("closes the hero command palette with Escape", () => {
    render(<Home />);

    fireEvent.click(screen.getAllByRole("button", { name: /search captures/i })[0]);
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    return waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
