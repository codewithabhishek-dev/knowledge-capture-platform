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

// Reads outside the PATCH: nothing to list, the stored capture for the detail.
const path = (p: string, stored: Capture) => (p === "/workspaces?limit=100" || p.endsWith("/tags") ? [] : stored);

function renderDetail(initial: Capture, onUnfavorited?: () => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  client.setQueryData(["captures", "detail", "c1"], initial);
  client.setQueryData(["captures", "tags", "c1"], []);
  client.setQueryData(["workspaces"], []);
  return render(
    <QueryClientProvider client={client}>
      <CaptureDetail captureId="c1" backHref="/app/captures" onDeleted={vi.fn()} onUnfavorited={onUnfavorited} />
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

  it("turns red immediately, before the server has answered", async () => {
    let answer: (c: Capture) => void = () => {};
    apiRequest.mockImplementation((_path: string, init?: { method?: string }) =>
      init?.method === "PATCH"
        ? new Promise<Capture>((resolve) => (answer = resolve))
        : Promise.resolve(path(_path, capture)),
    );
    renderDetail(capture);
    fireEvent.click(screen.getByRole("button", { name: "Add to favorites" }));
    // The PATCH is still pending, yet the heart is already filled.
    const filled = await screen.findByRole("button", { name: "Remove from favorites" });
    expect(filled.querySelector("svg")?.getAttribute("class")).toContain("fill-red-500");
    answer({ ...capture, is_favorite: true });
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove from favorites" })).toBeTruthy());
  });

  it("tells the Favorites page to close the detail when the favorite is removed, not when added", async () => {
    serve({ ...capture, is_favorite: true }, { ...capture, is_favorite: false });
    const onUnfavorited = vi.fn();
    renderDetail({ ...capture, is_favorite: true }, onUnfavorited);
    fireEvent.click(screen.getByRole("button", { name: "Remove from favorites" }));
    expect(onUnfavorited).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(apiRequest).toHaveBeenCalled());
    cleanup();

    serve(capture, { ...capture, is_favorite: true });
    const onOther = vi.fn();
    renderDetail(capture, onOther);
    fireEvent.click(screen.getByRole("button", { name: "Add to favorites" }));
    await screen.findByRole("button", { name: "Remove from favorites" });
    expect(onOther).not.toHaveBeenCalled();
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

describe("favorites lists", () => {
  it("drops an un-starred capture from a cached favorites list at once and restores it on failure", async () => {
    const { useSetCaptureFavorite } = await import("./use-captures");
    const { renderHook, act } = await import("@testing-library/react");
    const { EMPTY_FILTERS } = await import("./capture-query");
    const favoritesKey = ["captures", "list", { ...EMPTY_FILTERS, isFavorite: true }];
    const allKey = ["captures", "list", EMPTY_FILTERS];
    const starred = { ...capture, is_favorite: true, tags: [] };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    client.setQueryData(favoritesKey, [starred]);
    client.setQueryData(allKey, [starred]);
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    let fail: (e: Error) => void = () => {};
    apiRequest.mockImplementation(() => new Promise((_resolve, reject) => (fail = reject)));
    const { result } = renderHook(() => useSetCaptureFavorite(), { wrapper });

    let pending: Promise<unknown> = Promise.resolve();
    act(() => {
      pending = result.current.mutateAsync({ capture: starred, isFavorite: false }).catch(() => {});
    });
    await waitFor(() => expect(client.getQueryData<unknown[]>(favoritesKey)).toEqual([]));
    expect(client.getQueryData<{ is_favorite: boolean }[]>(allKey)?.[0].is_favorite).toBe(false);

    await act(async () => {
      fail(new Error("Server down"));
      await pending;
    });
    // The save failed: everything is back as it was.
    expect(client.getQueryData<unknown[]>(favoritesKey)).toEqual([starred]);
    expect(client.getQueryData<{ is_favorite: boolean }[]>(allKey)?.[0].is_favorite).toBe(true);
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
