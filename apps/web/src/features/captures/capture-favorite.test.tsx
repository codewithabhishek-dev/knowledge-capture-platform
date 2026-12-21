// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest, ApiError: class extends Error {} }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next/link", () => ({ default: ({ children, ...props }: { children: React.ReactNode }) => <a {...props}>{children}</a> }));

import type { Capture } from "@knowledge-capture/shared";
import { CaptureDetail } from "./capture-detail";
import { CaptureList } from "./capture-list";

const capture: Capture = {
  id: "c1", workspace_id: "w1", client_capture_id: null, capture_type: "note", content_format: "text",
  title: "My note", content: "Body", source_url: null, source_domain: null, source_title: null,
  source_favicon_url: null, is_favorite: false,
  captured_at: "2026-12-01T00:00:00Z", created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
};

function renderDetail(initial: Capture) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  client.setQueryData(["captures", "detail", "c1"], initial);
  client.setQueryData(["captures", "tags", "c1"], []);
  client.setQueryData(["workspaces"], []);
  return render(
    <QueryClientProvider client={client}>
      <CaptureDetail captureId="c1" backHref="/app/captures" onDeleted={vi.fn()} />
    </QueryClientProvider>,
  );
}

// Answers by path, like the API: reads return the stored capture, a PATCH returns `patched`
// (or fails). `stored` is what the server holds, so refetches never contradict the test.
function serve(stored: Capture, patched: Capture | Error) {
  apiRequest.mockImplementation(async (path: string, init?: { method?: string }) => {
    if (init?.method === "PATCH") {
      if (patched instanceof Error) throw patched;
      stored = patched;
      return patched;
    }
    if (path === "/workspaces?limit=100" || path.endsWith("/tags")) return [];
    return stored;
  });
}

beforeEach(() => {
  apiRequest.mockReset();
});
afterEach(cleanup);

describe("favorite heart", () => {
  it("is an outline heart that stars the capture and turns red once saved", async () => {
    serve(capture, { ...capture, is_favorite: true });
    renderDetail(capture);
    const heart = screen.getByRole("button", { name: "Add to favorites" });
    expect(heart.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(heart);

    await waitFor(() =>
      expect(apiRequest).toHaveBeenCalledWith("/captures/c1", { method: "PATCH", body: { is_favorite: true } }),
    );
    const filled = await screen.findByRole("button", { name: "Remove from favorites" });
    expect(filled.getAttribute("aria-pressed")).toBe("true");
    expect(filled.querySelector("svg")?.getAttribute("class")).toContain("fill-red-500");
  });

  it("removes the favorite when clicked again", async () => {
    serve({ ...capture, is_favorite: true }, { ...capture, is_favorite: false });
    renderDetail({ ...capture, is_favorite: true });
    fireEvent.click(screen.getByRole("button", { name: "Remove from favorites" }));
    await waitFor(() =>
      expect(apiRequest).toHaveBeenCalledWith("/captures/c1", { method: "PATCH", body: { is_favorite: false } }),
    );
    expect(await screen.findByRole("button", { name: "Add to favorites" })).toBeTruthy();
  });

  it("keeps the old state when saving fails", async () => {
    serve(capture, new Error("Server down"));
    renderDetail(capture);
    fireEvent.click(screen.getByRole("button", { name: "Add to favorites" }));
    await waitFor(() =>
      expect(apiRequest).toHaveBeenCalledWith("/captures/c1", { method: "PATCH", body: { is_favorite: true } }),
    );
    expect(await screen.findByRole("button", { name: "Add to favorites" })).toBeTruthy();
  });
});

describe("favorites in the list", () => {
  const props = {
    isLoading: false, error: null, onRetry: vi.fn(), workspaces: [], selectedId: null,
    hrefFor: (id: string) => `/x?capture=${id}`, hasActiveFilters: false,
    onClearFilters: vi.fn(), onCreate: vi.fn(), page: 0, onPageChange: vi.fn(),
  };

  function renderList(extra: Partial<Parameters<typeof CaptureList>[0]>) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["captures", "tags", "c1"], []);
    return render(
      <QueryClientProvider client={client}>
        <CaptureList captures={[capture]} {...props} {...extra} />
      </QueryClientProvider>,
    );
  }

  it("marks a favorite row with a red heart and leaves others unmarked", () => {
    renderList({ captures: [{ ...capture, is_favorite: true }] });
    expect(screen.getByRole("img", { name: "Favorite" })).toBeTruthy();
    cleanup();
    renderList({});
    expect(screen.queryByRole("img", { name: "Favorite" })).toBeNull();
  });

  it("explains an empty Favorites page instead of offering to create a capture", () => {
    renderList({ captures: [], favoritesOnly: true });
    expect(screen.getByText("No favorites yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "New capture" })).toBeNull();
  });
});
