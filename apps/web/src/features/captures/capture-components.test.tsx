// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import type { Capture, Workspace } from "@knowledge-capture/shared";
import { CaptureEditorDialog } from "./capture-editor-dialog";
import { CaptureList } from "./capture-list";
import { DeleteCaptureDialog } from "./delete-capture-dialog";

const workspace = { id: "w1", name: "Research", is_default: true } as Workspace;
const capture: Capture = {
  id: "c1", workspace_id: "w1", client_capture_id: null, capture_type: "note", content_format: "text",
  title: "My note", content: "Some body text", source_url: null, source_domain: null, source_title: null, source_favicon_url: null, is_favorite: false,
  captured_at: "2026-12-01T00:00:00Z", created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
};

function wrap(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{children}</QueryClientProvider>);
}

const listProps = {
  isLoading: false, error: null, onRetry: vi.fn(), workspaces: [workspace], selectedId: null,
  hrefFor: (id: string) => `/app/captures?capture=${id}`, hasActiveFilters: false,
  onClearFilters: vi.fn(), onCreate: vi.fn(), page: 0, onPageChange: vi.fn(),
};

beforeEach(() => {
  apiRequest.mockReset();
});
afterEach(cleanup);

describe("CaptureList", () => {
  it("shows items with workspace and marks the selected one", () => {
    wrap(<CaptureList {...listProps} captures={[capture]} selectedId="c1" />);
    expect(screen.getByText("My note")).toBeTruthy();
    expect(screen.getByText("Research")).toBeTruthy();
    expect(screen.getByRole("link", { name: /My note/ }).getAttribute("aria-current")).toBe("true");
  });

  it("shows loading, error with retry, and both empty states", () => {
    const { rerender } = wrap(<CaptureList {...listProps} captures={undefined} isLoading />);
    expect(screen.getByLabelText("Loading captures")).toBeTruthy();

    const client = new QueryClient();
    const ui = (props: object) => (
      <QueryClientProvider client={client}>
        <CaptureList {...listProps} captures={[]} {...props} />
      </QueryClientProvider>
    );
    rerender(ui({ error: new Error("Server down") }));
    expect(screen.getByRole("alert").textContent).toContain("Server down");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(listProps.onRetry).toHaveBeenCalled();

    rerender(ui({}));
    expect(screen.getByText("No captures yet")).toBeTruthy();
    rerender(ui({ hasActiveFilters: true }));
    expect(screen.getByText("No matching captures")).toBeTruthy();
  });
});

describe("CaptureEditorDialog", () => {
  it("blocks an invalid web capture without calling the API", async () => {
    apiRequest.mockResolvedValue([workspace]);
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Save capture" }));
    expect(await screen.findByText("Enter a title.")).toBeTruthy();
    expect(screen.getByText("Web captures need a source URL.")).toBeTruthy();
    expect(apiRequest).not.toHaveBeenCalledWith("/captures", expect.anything());
  });

  it("creates a note and reports it saved", async () => {
    apiRequest.mockImplementation(async (path: string) => (path === "/captures" ? capture : [workspace]));
    const onSaved = vi.fn();
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} onSaved={onSaved} />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Note" })); // Radix tabs activate on mousedown
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "My note" } });
    fireEvent.change(screen.getByLabelText("Content"), { target: { value: "Some body text" } });
    await screen.findAllByText("Research"); // workspaces loaded and preselected
    fireEvent.click(screen.getByRole("button", { name: "Save capture" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(capture));
    const post = apiRequest.mock.calls.find(([p]) => p === "/captures")![1];
    expect(post.body).toMatchObject({ capture_type: "note", title: "My note", source_url: null, workspace_id: "w1" });
  });

  it("edits only the changed field and shows server errors", async () => {
    apiRequest.mockImplementation(async (path: string) => {
      if (path === "/captures/c1") throw new Error("Title is invalid");
      return path.startsWith("/workspaces") ? [workspace] : [];
    });
    wrap(<CaptureEditorDialog open onOpenChange={vi.fn()} capture={capture} />);
    fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Renamed" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Title is invalid");
    expect(apiRequest).toHaveBeenCalledWith("/captures/c1", { method: "PATCH", body: { title: "Renamed" } });
  });
});

describe("DeleteCaptureDialog", () => {
  it("names the capture, deletes only on confirmation, then reports it", async () => {
    apiRequest.mockResolvedValue(undefined);
    const onDeleted = vi.fn();
    wrap(<DeleteCaptureDialog capture={capture} open onOpenChange={vi.fn()} onDeleted={onDeleted} />);
    expect(screen.getByText("My note")).toBeTruthy();
    expect(apiRequest).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith("/captures/c1", { method: "DELETE" });
  });

  it("stays open and shows the error when deletion fails", async () => {
    apiRequest.mockImplementation(async () => {
      throw new Error("Not Found");
    });
    const onDeleted = vi.fn();
    wrap(<DeleteCaptureDialog capture={capture} open onOpenChange={vi.fn()} onDeleted={onDeleted} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Not Found");
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
