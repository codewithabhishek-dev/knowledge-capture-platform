// @vitest-environment jsdom

import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));

import { EMPTY_FILTERS } from "./capture-query";
import {
  LIBRARY_REFRESH_MS,
  captureKeys,
  useCaptures,
  useCreateCapture,
  useDeleteCapture,
  useReplaceCaptureTags,
  useUpdateCapture,
} from "./use-captures";

const capture = { id: "c1", title: "T" } as never;
const input = {
  workspace_id: "w", capture_type: "note" as const, content_format: "text" as const,
  title: "T", content: "C", source_url: null,
};

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const spy = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, spy, wrapper };
}

beforeEach(() => {
  apiRequest.mockReset();
});

describe("useCaptures", () => {
  it("fetches the list for the filters", async () => {
    apiRequest.mockResolvedValue([capture]);
    const { wrapper } = setup();
    const { result } = renderHook(() => useCaptures({ ...EMPTY_FILTERS, workspaceId: "w1" }), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([capture]));
    expect(apiRequest).toHaveBeenCalledWith(expect.stringContaining("workspace_id=w1"));
  });

  it("surfaces API errors", async () => {
    apiRequest.mockImplementation(async () => {
      throw new Error("boom");
    });
    const { wrapper } = setup();
    const { result } = renderHook(() => useCaptures(EMPTY_FILTERS), { wrapper });
    await waitFor(() => expect(result.current.error?.message).toBe("boom"));
  });
});

describe("live updates from other clients (the browser extension)", () => {
  const fresh = { id: "c2", title: "Saved in the extension" } as never;

  it.each([
    ["All Captures", EMPTY_FILTERS],
    ["a workspace view", { ...EMPTY_FILTERS, workspaceId: "w1" }],
    ["a tag-filtered view", { ...EMPTY_FILTERS, tagIds: ["t1", "t2"] }],
    ["a search", { ...EMPTY_FILTERS, query: "quote" }],
  ])("%s shows a capture saved elsewhere on the next refresh, with no reload", async (_name, filters) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      apiRequest.mockResolvedValueOnce([capture]).mockResolvedValue([fresh, capture]);
      const { wrapper } = setup();
      const { result } = renderHook(() => useCaptures(filters), { wrapper });
      await waitFor(() => expect(result.current.data).toEqual([capture]));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(LIBRARY_REFRESH_MS + 100);
      });
      await waitFor(() => expect(result.current.data).toEqual([fresh, capture]));
      // Same filters on every request: filtering and search keep working while it refreshes.
      const paths = new Set(apiRequest.mock.calls.map(([path]) => path));
      expect(paths.size).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("refetches when the tab becomes visible again", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      apiRequest.mockResolvedValueOnce([capture]).mockResolvedValue([fresh, capture]);
      const { wrapper } = setup();
      const { result } = renderHook(() => useCaptures(EMPTY_FILTERS), { wrapper });
      await waitFor(() => expect(result.current.data).toEqual([capture]));

      focusManager.setFocused(false);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6_000); // past the short stale time, before the poll
      });
      act(() => focusManager.setFocused(true));
      await waitFor(() => expect(result.current.data).toEqual([fresh, capture]));
    } finally {
      focusManager.setFocused(undefined);
      vi.useRealTimers();
    }
  });

  it("keeps showing the list when a background refresh fails, and recovers on the next one", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      apiRequest.mockResolvedValueOnce([capture]).mockRejectedValueOnce(new Error("offline")).mockResolvedValue([fresh]);
      const { wrapper } = setup();
      const { result } = renderHook(() => useCaptures(EMPTY_FILTERS), { wrapper });
      await waitFor(() => expect(result.current.data).toEqual([capture]));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(LIBRARY_REFRESH_MS + 100);
      });
      await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(2));
      expect(result.current.data).toEqual([capture]); // the failed refresh does not blank the list

      await act(async () => {
        await vi.advanceTimersByTimeAsync(LIBRARY_REFRESH_MS + 100);
      });
      await waitFor(() => expect(result.current.data).toEqual([fresh]));
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("mutations", () => {
  it("create posts an idempotency key, caches the capture and invalidates lists and search", async () => {
    apiRequest.mockResolvedValue(capture);
    const { client, spy, wrapper } = setup();
    const { result } = renderHook(() => useCreateCapture(), { wrapper });
    await act(() => result.current.mutateAsync(input));
    const [path, init] = apiRequest.mock.calls[0];
    expect(path).toBe("/captures");
    expect(init.method).toBe("POST");
    expect(init.body.client_capture_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(client.getQueryData(captureKeys.detail("c1"))).toBe(capture);
    expect(spy).toHaveBeenCalledWith({ queryKey: ["captures", "list"] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ["captures", "search"] });
  });

  it("update patches only the given changes and refreshes the detail cache without refetching it", async () => {
    const updated = { id: "c1", title: "New" } as never;
    apiRequest.mockResolvedValue(updated);
    const { client, spy, wrapper } = setup();
    const { result } = renderHook(() => useUpdateCapture("c1"), { wrapper });
    await act(() => result.current.mutateAsync({ title: "New" }));
    expect(apiRequest).toHaveBeenCalledWith("/captures/c1", { method: "PATCH", body: { title: "New" } });
    expect(client.getQueryData(captureKeys.detail("c1"))).toBe(updated);
    expect(spy).not.toHaveBeenCalledWith({ queryKey: captureKeys.detail("c1") });
    expect(spy).toHaveBeenCalledWith({ queryKey: ["captures", "list"] });
  });

  it("delete removes cached detail and tags and invalidates lists", async () => {
    apiRequest.mockResolvedValue(undefined);
    const { client, spy, wrapper } = setup();
    client.setQueryData(captureKeys.detail("c1"), capture);
    client.setQueryData(captureKeys.tags("c1"), []);
    const { result } = renderHook(() => useDeleteCapture(), { wrapper });
    await act(() => result.current.mutateAsync("c1"));
    expect(apiRequest).toHaveBeenCalledWith("/captures/c1", { method: "DELETE" });
    expect(client.getQueryData(captureKeys.detail("c1"))).toBeUndefined();
    expect(client.getQueryData(captureKeys.tags("c1"))).toBeUndefined();
    expect(spy).toHaveBeenCalledWith({ queryKey: ["captures", "list"] });
  });

  it("delete keeps the cache and reports the error when the API fails", async () => {
    apiRequest.mockImplementation(async () => {
      throw new Error("Not Found");
    });
    const { client, wrapper } = setup();
    client.setQueryData(captureKeys.detail("c1"), capture);
    const { result } = renderHook(() => useDeleteCapture(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync("c1")).rejects.toThrow("Not Found");
    });
    expect(client.getQueryData(captureKeys.detail("c1"))).toBe(capture);
  });

  it("tag assignment replaces the whole set and stores the result", async () => {
    const tags = [{ id: "t1", name: "a", is_favorite: false, created_at: "" }];
    apiRequest.mockResolvedValue(tags);
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useReplaceCaptureTags(), { wrapper });
    await act(() => result.current.mutateAsync({ captureId: "c1", tagIds: ["t1"] }));
    expect(apiRequest).toHaveBeenCalledWith("/captures/c1/tags", { method: "PUT", body: { tag_ids: ["t1"] } });
    expect(client.getQueryData(captureKeys.tags("c1"))).toEqual(tags);
  });
});

describe("tags delivered with the list", () => {
  it("fills the tags cache so cards make no per-capture request", async () => {
    const tags = [{ id: "t1", name: "Read", is_favorite: false, created_at: "2026-01-01T00:00:00Z" }];
    apiRequest.mockResolvedValue([{ id: "c1", title: "T", tags }]);
    const { wrapper, client } = setup();
    const { result } = renderHook(() => useCaptures(EMPTY_FILTERS), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1));

    expect(client.getQueryData(["captures", "tags", "c1"])).toEqual(tags);
  });
});
