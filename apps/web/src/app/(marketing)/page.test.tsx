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
    const demo = within(document.getElementById("product-demo") as HTMLElement);
    fireEvent.click(demo.getByRole("button", { name: /all captures/i }));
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

  it("steps through hero captures and switches the Content, Source and Details sections", async () => {
    render(<Home />);

    const preview = screen.getByRole("group", { name: /interactive preview of the capture library/i });
    const details = screen.getByRole("region", { name: "Capture details" });
    expect(details.textContent).toContain("Understanding Transformer Architecture");

    fireEvent.keyDown(preview, { key: "ArrowDown" });
    // The detail pane swaps items after its exit animation finishes.
    await screen.findByRole("heading", { name: "FastAPI Dependency Injection" });

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Source" }));
    expect((await screen.findByText(/fastapi-guides\.example\/dependencies/)).textContent).toContain("https://");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Details" }));
    expect(await screen.findByText("Created")).toBeTruthy();
    expect(screen.getByText("Updated")).toBeTruthy();
  });

  it("searches, filters by workspace and tag, and navigates in the hero preview", async () => {
    render(<Home />);

    const list = screen.getByRole("region", { name: "Captures" });
    const nav = screen.getByRole("navigation", { name: /preview navigation/i });
    expect(within(list).getByText("Building Reliable AI Agents")).toBeTruthy();

    fireEvent.change(within(list).getByRole("textbox", { name: /search captures/i }), { target: { value: "event loop" } });
    expect(within(list).getByText("Python Async Programming")).toBeTruthy();
    expect(within(list).queryByText("Building Reliable AI Agents")).toBeNull();
    fireEvent.change(within(list).getByRole("textbox", { name: /search captures/i }), { target: { value: "zzz" } });
    expect(within(list).getByText(/no captures match/i)).toBeTruthy();
    fireEvent.click(within(nav).getByRole("button", { name: /all captures/i }));
    expect((within(list).getByRole("textbox", { name: /search captures/i }) as HTMLInputElement).value).toBe("");
    fireEvent.click(within(nav).getByRole("button", { name: /Databases/ }));
    expect(within(list).queryByText("Python Async Programming")).toBeNull();
    expect(within(list).getByText("PostgreSQL Index Optimization")).toBeTruthy();

    fireEvent.click(within(nav).getByRole("button", { name: /#?performance/ }));
    expect(within(list).queryByText(/Ownership checks/)).toBeNull();
    fireEvent.click(within(list).getByRole("button", { name: "Remove filter Databases" }));
    expect(within(list).getByText("Python Async Programming")).toBeTruthy();

    fireEvent.click(within(nav).getByRole("button", { name: /dashboard/i }));
    expect(await screen.findByRole("region", { name: "Dashboard" })).toBeTruthy();
  });

  it("edits, tags and deletes a capture in the hero preview", async () => {
    render(<Home />);

    const details = screen.getByRole("region", { name: "Capture details" });
    fireEvent.click(within(details).getByRole("button", { name: "#python" }));
    expect(within(details).getByRole("button", { name: "#python" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(within(details).getByRole("button", { name: /edit/i }));
    const title = await within(details).findByRole("textbox", { name: "Title" });
    fireEvent.change(title, { target: { value: "" } });
    expect((within(details).getByRole("button", { name: /save changes/i }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(title, { target: { value: "Transformers, explained" } });
    fireEvent.click(within(details).getByRole("button", { name: /save changes/i }));
    expect(await within(details).findByRole("heading", { name: "Transformers, explained" })).toBeTruthy();

    fireEvent.click(within(details).getByRole("button", { name: /delete/i }));
    fireEvent.click(within(details).getByRole("button", { name: "Cancel" }));
    expect(within(details).getByRole("heading", { name: "Transformers, explained" })).toBeTruthy();
    fireEvent.click(within(details).getByRole("button", { name: /delete/i }));
    fireEvent.click(within(details).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByText("Transformers, explained")).toBeNull());
  });

  it("jumps to a capture from the hero command palette", async () => {
    render(<Home />);

    fireEvent.click(screen.getAllByRole("button", { name: /search captures/i })[0]);
    const search = screen.getByRole("combobox");
    fireEvent.change(search, { target: { value: "reliable" } });
    fireEvent.keyDown(search, { key: "Enter" });
    await waitFor(() => {
      expect(screen.getByRole("region", { name: "Capture details" }).textContent).toContain("Building Reliable AI Agents");
    });
    expect(screen.queryByRole("dialog")).toBeNull();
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
