// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/hooks/use-auth-session", () => ({
  useAuthSession: () => ({ user: { id: "u", email: "a@b.c", name: "Ada Lovelace", avatarUrl: null }, loading: false }),
}));

import { DashboardView } from "./dashboard-view";

const workspace = { id: "w1", name: "Research", description: null, is_default: true };
const capture = {
  id: "c1", workspace_id: "w1", capture_type: "note", content_format: "text", title: "First idea",
  content: "Body text", source_url: null, source_domain: null, source_title: null,
  source_favicon_url: null, created_at: "2026-12-09T10:00:00Z",
};

function routes(overrides: Record<string, unknown> = {}) {
  const table: Record<string, unknown> = {
    "/workspaces": [workspace],
    "/tags": [{ id: "t1", name: "alpha" }, { id: "t2", name: "beta" }],
    "/captures/summary": { total: 7, created_since: 2, by_workspace: [{ workspace_id: "w1", count: 7 }] },
    "/captures": [capture],
    "/captures/c1/tags": [],
    ...overrides,
  };
  apiRequest.mockImplementation(async (path: string) => {
    const key = Object.keys(table).sort((a, b) => b.length - a.length).find((k) => path.startsWith(k + "?") || path === k);
    const value = key ? table[key] : [];
    if (value instanceof Error) throw value;
    return value;
  });
}

function renderView() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><DashboardView /></QueryClientProvider>);
}

afterEach(cleanup);
beforeEach(() => { apiRequest.mockReset(); push.mockReset(); });

describe("DashboardView", () => {
  it("shows real counts, recent captures and workspace counts", async () => {
    routes();
    renderView();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^Good (morning|afternoon|evening), Ada$/);
    await screen.findByText("First idea");
    const overview = screen.getByLabelText("Overview");
    await waitFor(() => expect(overview.textContent).toContain("7"));
    expect(overview.textContent).toMatch(/Workspaces1/);
    expect(overview.textContent).toMatch(/Tags2/);
    expect(overview.textContent).toMatch(/Captured today2/);
    const workspaces = within(document.getElementById("workspaces")!);
    expect(workspaces.getByRole("link", { name: /Research/ }).getAttribute("href")).toBe("/app/captures?workspace=w1");
    expect(screen.getByRole("link", { name: /First idea/ }).getAttribute("href")).toBe("/app/captures?capture=c1");
  });

  it("fetches the summary once for both the stats and the workspace list", async () => {
    routes();
    renderView();
    await screen.findByText("First idea");
    const summaryCalls = apiRequest.mock.calls.filter(([p]) => String(p).startsWith("/captures/summary"));
    expect(summaryCalls).toHaveLength(1);
  });

  it("explains an empty library", async () => {
    routes({ "/captures": [], "/workspaces": [], "/captures/summary": { total: 0, created_since: 0, by_workspace: [] } });
    renderView();
    await screen.findByText("No captures yet");
    expect(screen.getByText("No workspaces yet")).toBeTruthy();
  });

  it("shows an error with retry when captures fail to load", async () => {
    routes({ "/captures": new Error("Server down") });
    renderView();
    const alert = await screen.findAllByRole("alert");
    expect(alert.some((a) => a.textContent?.includes("Server down"))).toBe(true);
  });

  it("sends the search text to the captures page", async () => {
    routes();
    renderView();
    const box = screen.getByRole("searchbox", { name: "Search your captures" });
    fireEvent.change(box, { target: { value: "rust async" } });
    fireEvent.submit(box);
    expect(push).toHaveBeenCalledWith("/app/captures?q=rust%20async");
  });

  it("opens the existing capture dialog from New capture", async () => {
    routes();
    renderView();
    fireEvent.click(screen.getByRole("button", { name: /New capture/ }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });
});
