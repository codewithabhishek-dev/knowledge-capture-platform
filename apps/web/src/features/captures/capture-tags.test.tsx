// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import type { Tag } from "@knowledge-capture/shared";
import { tagsKey } from "@/features/tags/use-tags";
import { CaptureTags } from "./capture-tags";
import { ActiveTagFilters } from "./active-tag-filters";
import { captureKeys } from "./use-captures";

const tag = (id: string, name: string): Tag => ({ id, name, is_favorite: false, created_at: "" });
const all = [tag("t1", "python"), tag("t2", "design"), tag("t3", "reading")];

function setup(assigned: Tag[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  client.setQueryData(tagsKey, all);
  client.setQueryData(captureKeys.tags("c1"), assigned);
  const view = render(
    <QueryClientProvider client={client}>
      <CaptureTags captureId="c1" />
    </QueryClientProvider>,
  );
  return { client, ...view };
}

const putBodies = () =>
  apiRequest.mock.calls.filter(([, init]) => init?.method === "PUT").map(([, init]) => init.body.tag_ids);

beforeEach(() => {
  // jsdom lacks ResizeObserver, which the command list (cmdk) needs.
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  apiRequest.mockReset();
  apiRequest.mockImplementation(async (_path: string, init: { body: { tag_ids: string[] } }) =>
    init.body.tag_ids.map((id) => all.find((t) => t.id === id)),
  );
});
afterEach(cleanup);

describe("CaptureTags", () => {
  it("shows assigned tags and an empty collection as 'Add tags'", () => {
    setup([]);
    expect(screen.getByRole("button", { name: /Add tags/ })).toBeTruthy();
    cleanup();
    setup([all[0]]);
    expect(screen.getByText("python")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Edit tags/ })).toBeTruthy();
  });

  it("removing a tag sends the complete remaining set and updates the cache", async () => {
    const { client } = setup([all[0], all[1]]);
    fireEvent.click(screen.getByRole("button", { name: "Remove tag python" }));
    await waitFor(() => expect(putBodies()).toEqual([["t2"]]));
    await waitFor(() => expect(client.getQueryData(captureKeys.tags("c1"))).toEqual([all[1]]));
    expect(screen.queryByText("python")).toBeNull();
  });

  it("picking another tag sends the full set (existing plus new), not just the new tag", async () => {
    setup([all[0]]);
    fireEvent.click(screen.getByRole("button", { name: /Edit tags/ }));
    fireEvent.click(await screen.findByText("design"));
    await waitFor(() => expect(putBodies()).toEqual([["t1", "t2"]]));
  });

  it("deselecting in the picker removes just that tag from the set", async () => {
    setup([all[0], all[1]]);
    fireEvent.click(screen.getByRole("button", { name: /Edit tags/ }));
    const items = await screen.findAllByRole("option");
    fireEvent.click(items.find((i) => i.textContent?.includes("python"))!);
    await waitFor(() => expect(putBodies()).toEqual([["t2"]]));
  });

  it("keeps the previous tags and reports the error when the replace fails", async () => {
    apiRequest.mockImplementation(async () => {
      throw new Error("Tag not found");
    });
    const { client } = setup([all[0]]);
    fireEvent.click(screen.getByRole("button", { name: "Remove tag python" }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalled());
    expect(client.getQueryData(captureKeys.tags("c1"))).toEqual([all[0]]);
  });
});

describe("ActiveTagFilters", () => {
  it("shows every selected tag, removable, and labels unknown ids", () => {
    const onRemove = vi.fn();
    render(<ActiveTagFilters tagIds={["t1", "gone"]} tags={all} onRemove={onRemove} />);
    expect(screen.getByText("python")).toBeTruthy();
    expect(screen.getByText("Unknown tag")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove tag filter Unknown tag" }));
    expect(onRemove).toHaveBeenCalledWith("gone");
  });

  it("renders nothing without filters", () => {
    const { container } = render(<ActiveTagFilters tagIds={[]} tags={all} onRemove={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });
});
