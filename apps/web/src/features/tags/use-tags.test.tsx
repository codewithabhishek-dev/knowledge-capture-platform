// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));

import { captureKeys } from "@/features/captures/use-captures";
import { tagsKey, useCreateTag, useDeleteTag, useRenameTag } from "./use-tags";

const tag = (id: string, name: string) => ({ id, name, created_at: "" });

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
