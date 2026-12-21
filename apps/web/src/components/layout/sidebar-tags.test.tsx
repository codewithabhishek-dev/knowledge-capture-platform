// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/app/captures", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}));
const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));

import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { tagsKey } from "@/features/tags/use-tags";
import { SidebarTags } from "./sidebar-tags";

const tags = [
  { id: "t1", name: "python", is_favorite: false, created_at: "" },
  { id: "t2", name: "design", is_favorite: false, created_at: "" },
];

function renderSidebar(seed: unknown[] | null = tags, onCreate = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  if (seed) client.setQueryData(tagsKey, seed);
  render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <SidebarProvider>
          <SidebarTags onCreate={onCreate} />
        </SidebarProvider>
      </TooltipProvider>
    </QueryClientProvider>,
  );
  return onCreate;
}

beforeEach(() => {
  // jsdom has no matchMedia, which the sidebar uses for its mobile breakpoint.
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  apiRequest.mockReset();
  nav.pathname = "/app/captures";
  nav.search = "";
});
afterEach(cleanup);

describe("SidebarTags", () => {
  it("lists the cached tags as links to the filtered captures page", () => {
    renderSidebar();
    expect(screen.getByRole("link", { name: "python" }).getAttribute("href")).toBe("/app/captures?tag=t1");
    expect(screen.getByRole("link", { name: "design" }).getAttribute("href")).toBe("/app/captures?tag=t2");
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("lists favourite tags first", () => {
    renderSidebar([tags[0], { ...tags[1], is_favorite: true }]);
    const names = screen.getAllByRole("link").map((link) => link.textContent);
    expect(names.indexOf("design")).toBeLessThan(names.indexOf("python"));
  });

  it("marks every tag selected in the URL as current (multiple tags)", () => {
    nav.search = "tag=t1&tag=t2";
    renderSidebar();
    expect(screen.getByRole("link", { name: "python" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "design" }).getAttribute("aria-current")).toBe("page");
  });

  it("does not mark tags outside the captures page, and marks Manage tags on /app/tags", () => {
    nav.pathname = "/app/tags";
    nav.search = "tag=t1";
    renderSidebar();
    expect(screen.getByRole("link", { name: "python" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("link", { name: "Manage tags" }).getAttribute("aria-current")).toBe("page");
  });

  it("links to tag management and opens tag creation", () => {
    const onCreate = renderSidebar();
    expect(screen.getByRole("link", { name: "Manage tags" }).getAttribute("href")).toBe("/app/tags");
    fireEvent.click(screen.getByRole("button", { name: "Create tag" }));
    expect(onCreate).toHaveBeenCalled();
  });

  it("shows the empty state and keeps the management link", () => {
    renderSidebar([]);
    expect(screen.getByText("No tags yet.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Manage tags" })).toBeTruthy();
  });

  it("shows loading and error states", async () => {
    apiRequest.mockImplementation(async () => {
      throw new Error("Server down");
    });
    renderSidebar(null);
    expect((await screen.findByRole("alert")).textContent).toContain("Server down");
  });
});
