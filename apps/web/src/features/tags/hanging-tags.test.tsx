// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-request", () => ({ apiRequest: vi.fn() }));

import { HangingTags } from "./hanging-tags";
import { tagsKey } from "./use-tags";

const tags = [
  { id: "t1", name: "python", is_favorite: false, created_at: "2026-01-01T00:00:00Z" },
  { id: "t2", name: "design", is_favorite: false, created_at: "2026-01-02T00:00:00Z" },
];

function wrap(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(tagsKey, tags);
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}
afterEach(cleanup);

describe("HangingTags", () => {
  it("renders every tag as a label with a palette colour, using the same colour for the same tag", () => {
    const { container } = wrap(<HangingTags tags={tags} attach="string" />);
    const labels = [...container.querySelectorAll<HTMLElement>(".tag-label")];
    expect(labels.map((l) => l.textContent)).toEqual(["python", "design"]);
    expect(labels[0].dataset.tagColor).not.toBe(labels[1].dataset.tagColor);
    cleanup();
    const again = wrap(<HangingTags tags={[tags[0]]} attach="hole" />);
    expect(again.container.querySelector<HTMLElement>(".tag-label")!.dataset.tagColor).toBe(labels[0].dataset.tagColor);
  });

  it("draws no string without tags, and decorative parts are hidden from assistive tech", () => {
    const { container } = wrap(<HangingTags tags={[]} attach="hole" />);
    expect(container.querySelectorAll("[aria-hidden=true]")).toHaveLength(1); // the hole only
  });

  it("removes a tag through its labelled button", () => {
    const onRemove = vi.fn();
    wrap(<HangingTags tags={tags} attach="hole" onRemove={onRemove} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove tag design" }));
    expect(onRemove).toHaveBeenCalledWith(tags[1]);
  });
});
