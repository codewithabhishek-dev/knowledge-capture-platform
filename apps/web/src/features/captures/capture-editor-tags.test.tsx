// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import type { Capture, Tag, Workspace } from "@knowledge-capture/shared";
import { CaptureEditorDialog } from "./capture-editor-dialog";

const workspace = { id: "w1", name: "Research", is_default: true } as Workspace;
const tag = (id: string, name: string): Tag => ({ id, name, is_favorite: false, created_at: "" });
const allTags = [tag("t1", "python"), tag("t2", "design"), tag("t3", "reading")];
const capture: Capture = {
  id: "c1", workspace_id: "w1", client_capture_id: null, capture_type: "note", content_format: "text",
  title: "My note", content: "Some body text", source_url: null, source_domain: null, source_title: null, source_favicon_url: null, is_favorite: false,
  captured_at: "2026-12-01T00:00:00Z", created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
};

interface Fake {
  tags?: Tag[];
  assigned?: Tag[];
  putFails?: number; // how many PUT calls fail before one succeeds
  tagsError?: boolean;
  assignedError?: boolean;
}

function fakeApi({ tags = allTags, assigned = [], putFails = 0, tagsError, assignedError }: Fake = {}) {
  let failures = putFails;
  apiRequest.mockImplementation(async (path: string, init?: { method?: string; body?: Record<string, unknown> }) => {
    if (path.startsWith("/workspaces")) return [workspace];
    if (path.startsWith("/tags")) {
      if (tagsError) throw new Error("Tags are down");
      return tags;
    }
    if (path === "/captures" && init?.method === "POST") return capture;
    if (path === "/captures/c1" && init?.method === "PATCH") return { ...capture, ...init.body };
    if (path === "/captures/c1/tags" && init?.method === "PUT") {
      if (failures-- > 0) throw new Error("Tag service unavailable");
      return (init.body!.tag_ids as string[]).map((id) => allTags.find((t) => t.id === id));
    }
    if (path === "/captures/c1/tags") {
      if (assignedError) throw new Error("Could not load tags");
      return assigned;
    }
    throw new Error(`unexpected ${path}`);
  });
}

const calls = (method: string, path?: string) =>
  apiRequest.mock.calls.filter(([p, i]) => i?.method === method && (!path || p === path));
const putBodies = () => calls("PUT").map(([, i]) => i.body.tag_ids);

function wrap(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

async function fillNote() {
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Note" })); // Radix tabs activate on mousedown
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "My note" } });
  fireEvent.change(screen.getByLabelText("Content"), { target: { value: "Some body text" } });
  await screen.findAllByText("Research");
}

async function pick(...names: string[]) {
  fireEvent.click(await screen.findByRole("button", { name: /Add tags|Add more/ }));
  for (const name of names) fireEvent.click(await screen.findByRole("option", { name: new RegExp(name) }));
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
}

const save = (label = "Save capture") => fireEvent.click(screen.getByRole("button", { name: label }));

beforeEach(() => {
  // jsdom lacks these, which the command list (cmdk) and popover need.
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  apiRequest.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});
afterEach(cleanup);

describe("creating a capture with tags", () => {
  it("without tags: creates the capture and never calls the tag endpoint", async () => {
    fakeApi();
    const onSaved = vi.fn();
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} onSaved={onSaved} />);
    await fillNote();
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(capture));
    expect(calls("PUT")).toHaveLength(0);
  });

  it("with several tags: creates first, then sends the complete set once", async () => {
    fakeApi();
    const onSaved = vi.fn();
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} onSaved={onSaved} />);
    await fillNote();
    await pick("python", "reading");
    expect(screen.getByText("python")).toBeTruthy();
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(putBodies()).toEqual([["t1", "t3"]]);
    const order = apiRequest.mock.calls.filter(([, i]) => i?.method).map(([p, i]) => `${i.method} ${p}`);
    expect(order).toEqual(["POST /captures", "PUT /captures/c1/tags"]);
  });

  it("tags can be removed again before saving", async () => {
    fakeApi();
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} onSaved={vi.fn()} />);
    await fillNote();
    await pick("python", "design");
    fireEvent.click(screen.getByRole("button", { name: "Remove tag python" }));
    save();
    await waitFor(() => expect(putBodies()).toEqual([["t2"]]));
  });

  it("a tag failure says the capture was created, keeps the selection and retries without a second capture", async () => {
    fakeApi({ putFails: 1 });
    const onSaved = vi.fn();
    const onOpenChange = vi.fn();
    wrap(<CaptureEditorDialog open onOpenChange={onOpenChange} onSaved={onSaved} />);
    await fillNote();
    await pick("python");
    save();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/capture was created, but its tags could not be saved/i);
    expect(toast.error).toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByText("python")).toBeTruthy(); // selection kept

    save("Retry saving tags");
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(capture));
    expect(calls("POST", "/captures")).toHaveLength(1);
    expect(putBodies()).toEqual([["t1"], ["t1"]]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("after a successful save the next save creates a new capture (no stale retry state)", async () => {
    fakeApi();
    // onOpenChange does nothing, like a parent that keeps the dialog mounted.
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} onSaved={vi.fn()} />);
    await fillNote();
    await pick("python");
    save();
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    save();
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2));
    expect(calls("POST", "/captures")).toHaveLength(2);
  });

  it("closing after a tag failure still opens the created capture", async () => {
    fakeApi({ putFails: 5 });
    const onSaved = vi.fn();
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} onSaved={onSaved} />);
    await fillNote();
    await pick("python");
    save();
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onSaved).toHaveBeenCalledWith(capture);
  });
});

describe("tag field states", () => {
  it("shows loading, then the empty state in the picker", async () => {
    fakeApi({ tags: [] });
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} />);
    expect(screen.getByText("Loading tags...")).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Add tags" }));
    expect(await screen.findByText("No tags yet.")).toBeTruthy();
  });

  it("shows an error when tags cannot be loaded", async () => {
    fakeApi({ tagsError: true });
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} />);
    expect((await screen.findByText("Tags are down")).closest("[role=alert]")).toBeTruthy();
  });

  it("searches tags by name", async () => {
    fakeApi();
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Add tags" }));
    fireEvent.change(await screen.findByPlaceholderText("Find a tag..."), { target: { value: "des" } });
    expect(screen.queryByRole("option", { name: /python/ })).toBeNull();
    expect(screen.getByRole("option", { name: /design/ })).toBeTruthy();
  });

  it("the picker can be driven from the keyboard", async () => {
    fakeApi();
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Add tags" }));
    const input = await screen.findByPlaceholderText("Find a tag...");
    fireEvent.change(input, { target: { value: "read" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByRole("button", { name: "Remove tag reading" })).toBeTruthy();
  });
});

describe("editing a capture's tags", () => {
  const assigned = [tag("t1", "python"), tag("t2", "design")];

  it("preselects the assigned tags", async () => {
    fakeApi({ assigned });
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} capture={capture} />);
    expect(await screen.findByRole("button", { name: "Remove tag python" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove tag design" })).toBeTruthy();
  });

  it("editing only the title does not touch the tags", async () => {
    fakeApi({ assigned });
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} capture={capture} />);
    fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Renamed" } });
    save("Save changes");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Changes saved"));
    expect(calls("PATCH", "/captures/c1")[0][1].body).toEqual({ title: "Renamed" });
    expect(calls("PUT")).toHaveLength(0);
  });

  it("adding a tag sends the complete set and no PATCH when nothing else changed", async () => {
    fakeApi({ assigned });
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} capture={capture} />);
    await screen.findByRole("button", { name: "Remove tag python" });
    await pick("reading");
    save("Save changes");
    await waitFor(() => expect(putBodies()).toEqual([["t1", "t2", "t3"]]));
    expect(calls("PATCH")).toHaveLength(0);
  });

  it("removing one tag and clearing all tags", async () => {
    fakeApi({ assigned });
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} capture={capture} />);
    fireEvent.click(await screen.findByRole("button", { name: "Remove tag python" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove tag design" }));
    save("Save changes");
    await waitFor(() => expect(putBodies()).toEqual([[]]));
  });

  it("a tag failure after a saved edit reports it and a retry only repeats the tags", async () => {
    fakeApi({ assigned, putFails: 1 });
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} capture={capture} />);
    fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Renamed" } });
    fireEvent.click(screen.getByRole("button", { name: "Remove tag python" }));
    save("Save changes");
    expect((await screen.findByRole("alert")).textContent).toMatch(/changes were saved, but its tags could not be saved/i);
    save("Retry saving tags");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Changes saved"));
    expect(calls("PATCH")).toHaveLength(1);
    expect(putBodies()).toEqual([["t2"], ["t2"]]);
  });

  it("does not offer the form when the current tags cannot be loaded (saving would wipe them)", async () => {
    fakeApi({ assignedError: true });
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} capture={capture} />);
    expect((await screen.findByText("Could not load tags")).closest("[role=alert]")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
  });
});
