// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  readActivePage: vi.fn(),
  loadOrganization: vi.fn(),
  createCapture: vi.fn(),
  setCaptureTags: vi.fn(),
}));

vi.mock("./page-info", () => ({
  readActivePage: mocks.readActivePage,
  trimSelection: (value: string) => value.trim(),
  MAX_CONTENT_LENGTH: 1_000_000,
  MAX_TITLE_LENGTH: 500,
  MAX_URL_LENGTH: 2048,
  isHttpUrl: (value: string) => value.startsWith("http://") || value.startsWith("https://"),
}));
vi.mock("../background/pending-capture", () => ({
  discardPendingCapture: vi.fn(),
  readPendingCapture: vi.fn(),
}));
vi.mock("./worker", () => ({
  worker: {
    loadOrganization: mocks.loadOrganization,
    createCapture: mocks.createCapture,
    setCaptureTags: mocks.setCaptureTags,
  },
  WorkerError: class WorkerError extends Error { status?: number },
}));

import { CaptureScreen } from "./capture-screen";

let root: Root;
let container: HTMLDivElement;
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
});

async function renderScreen() {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<CaptureScreen onSignedOut={vi.fn()} />);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
}

describe("CaptureScreen structuring flow", () => {
  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    mocks.readActivePage.mockClear();
    mocks.loadOrganization.mockClear();
    mocks.createCapture.mockClear();
    mocks.setCaptureTags.mockClear();
    mocks.readActivePage.mockResolvedValue({
      kind: "ok",
      page: {
        url: "https://docs.example.test/guide",
        title: "API Guide",
        selection: "API GUIDE Read the docs Install First Nested",
        selectionHtml: '<h2>API GUIDE</h2><p>Read <a href="/install">the docs</a>.</p><ul><li>First<ul><li>Nested</li></ul></li></ul>',
        faviconUrl: "https://docs.example.test/favicon.ico",
      },
    });
    mocks.loadOrganization.mockResolvedValue({
      workspaces: [{ id: "w1", name: "Research", is_default: true }],
      tags: [],
    });
    mocks.createCapture.mockResolvedValue({ id: "c1", title: "API Guide" });
    mocks.setCaptureTags.mockResolvedValue([]);
  });

  it("previews structured content and saves only after explicit confirmation", async () => {
    await renderScreen();
    const preview = container.querySelector<HTMLTextAreaElement>("#capture-text")!;
    expect(preview.value).toContain("## API GUIDE");
    expect(preview.value).toContain("[the docs](https://docs.example.test/install)");
    expect(preview.value).toContain("- First\n  - Nested");
    expect(mocks.createCapture).not.toHaveBeenCalled();

    const save = Array.from(container.querySelectorAll("button")).find((button) => button.textContent === "Save Capture")!;
    await act(async () => {
      save.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mocks.createCapture).toHaveBeenCalledTimes(1);
    expect(mocks.createCapture).toHaveBeenCalledWith(expect.objectContaining({
      capture_type: "selection",
      content_format: "markdown",
      content: expect.stringContaining("## API GUIDE"),
      workspace_id: "w1",
      source_url: "https://docs.example.test/guide",
      source_title: "API Guide",
    }));
    expect(container.textContent).toContain("Saved to your library");
  });

  it("lets the user restore the untouched source selection before saving", async () => {
    await renderScreen();
    const preview = container.querySelector<HTMLTextAreaElement>("#capture-text")!;
    expect(preview.value).toContain("## API GUIDE");
    const restore = Array.from(container.querySelectorAll("button")).find((button) => button.textContent === "Restore original selection")!;
    act(() => restore.click());
    expect(preview.value).toBe("API GUIDE Read the docs Install First Nested");
  });
});
