// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));

import { captureKeys } from "@/features/captures/use-captures";
import { favouritesFirst, tagsKey, useCreateTag, useDeleteTag, useRenameTag, useSetTagFavorite } from "./use-tags";

const tag = (id: string, name: string) => ({ id, name, is_favorite: false, created_at: "" });

function setup(initial = [tag("t1", "python"), tag("t3", "zen")]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  client.setQueryData(tagsKey, initial);
  const spy = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, spy, wrapper };
}

beforeEach(() => {
  apiRequest.mockReset();
});

describe("tag favourites", () => {
  it("patches only is_favorite and updates the tag in every cache without refetching", async () => {
    apiRequest.mockResolvedValue({ ...tag("t3", "zen"), is_favorite: true });
    const { client, spy, wrapper } = setup();
    client.setQueryData(["captures", "tags", "c1"], [tag("t3", "zen")]);
    const { result } = renderHook(() => useSetTagFavorite(), { wrapper });
    await act(() => result.current.mutateAsync({ id: "t3", isFavorite: true }));
    expect(apiRequest).toHaveBeenCalledWith("/tags/t3", { method: "PATCH", body: { is_favorite: true } });
    expect((client.getQueryData(tagsKey) as { is_favorite: boolean }[]).map((t) => t.is_favorite)).toEqual([false, true]);
    expect(client.getQueryData(["captures", "tags", "c1"])).toEqual([{ ...tag("t3", "zen"), is_favorite: true }]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("leaves the cache alone when the request fails", async () => {
    apiRequest.mockRejectedValue(new Error("Server down"));
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useSetTagFavorite(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "t1", isFavorite: true })).rejects.toThrow("Server down");
    });
    expect((client.getQueryData(tagsKey) as { is_favorite: boolean }[]).some((t) => t.is_favorite)).toBe(false);
  });

  it("puts favourites first and keeps the alphabetical order inside each group", () => {
    const fav = (id: string, name: string) => ({ ...tag(id, name), is_favorite: true });
    const ordered = favouritesFirst([tag("a", "a"), fav("b", "b"), tag("c", "c"), fav("d", "d")]);
    expect(ordered.map((t) => t.name)).toEqual(["b", "d", "a", "c"]);
  });
});

describe("tag mutations and cache", () => {
  it("create posts only the name and inserts the tag in alphabetical order without refetching", async () => {
    apiRequest.mockResolvedValue(tag("t2", "Design"));
    const { client, spy, wrapper } = setup();
    const { result } = renderHook(() => useCreateTag(), { wrapper });
    await act(() => result.current.mutateAsync("Design"));
    expect(apiRequest).toHaveBeenCalledWith("/tags", { method: "POST", body: { name: "Design" } });
    expect((client.getQueryData(tagsKey) as { name: string }[]).map((t) => t.name)).toEqual(["Design", "python", "zen"]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("create surfaces a duplicate-name conflict and leaves the cache alone", async () => {
    apiRequest.mockImplementation(async () => {
      throw new Error("A tag with this name already exists");
    });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useCreateTag(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync("PYTHON")).rejects.toThrow("already exists");
    });
    expect(client.getQueryData(tagsKey)).toHaveLength(2);
  });

  it("rename patches the name and updates the tag list and every cached capture's tags", async () => {
    apiRequest.mockResolvedValue(tag("t1", "Alpha"));
    const { client, wrapper } = setup();
    client.setQueryData(captureKeys.tags("c1"), [tag("t1", "python"), tag("t3", "zen")]);
    client.setQueryData(captureKeys.tags("c2"), [tag("t3", "zen")]);
    const { result } = renderHook(() => useRenameTag(), { wrapper });
    await act(() => result.current.mutateAsync({ id: "t1", name: "Alpha" }));
    expect(apiRequest).toHaveBeenCalledWith("/tags/t1", { method: "PATCH", body: { name: "Alpha" } });
    expect((client.getQueryData(tagsKey) as { name: string }[]).map((t) => t.name)).toEqual(["Alpha", "zen"]);
    expect((client.getQueryData(captureKeys.tags("c1")) as { name: string }[]).map((t) => t.name)).toEqual(["Alpha", "zen"]);
    expect(client.getQueryData(captureKeys.tags("c2"))).toEqual([tag("t3", "zen")]);
  });

  it("delete removes the tag from the tag list and from every cached capture, and marks capture lists stale", async () => {
    apiRequest.mockResolvedValue(undefined);
    const { client, spy, wrapper } = setup();
    client.setQueryData(captureKeys.tags("c1"), [tag("t1", "python"), tag("t3", "zen")]);
    const { result } = renderHook(() => useDeleteTag(), { wrapper });
    await act(() => result.current.mutateAsync("t1"));
    expect(apiRequest).toHaveBeenCalledWith("/tags/t1", { method: "DELETE" });
    expect(client.getQueryData(tagsKey)).toEqual([tag("t3", "zen")]);
    expect(client.getQueryData(captureKeys.tags("c1"))).toEqual([tag("t3", "zen")]);
    expect(spy).toHaveBeenCalledWith({ queryKey: ["captures", "list"] });
  });

  it("a failed delete keeps every cache entry", async () => {
    apiRequest.mockImplementation(async () => {
      throw new Error("Tag not found");
    });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useDeleteTag(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync("t1")).rejects.toThrow("Tag not found");
    });
    expect(client.getQueryData(tagsKey)).toHaveLength(2);
  });
});
