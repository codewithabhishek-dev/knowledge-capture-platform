// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/app/captures",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ replace: vi.fn() }),
}));
const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));

import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { workspacesKey } from "@/features/workspaces/use-workspaces";
import { SidebarWorkspaces } from "./sidebar-workspaces";

const workspace = (id: string, name: string, is_default = false) => ({ id, name, is_default });

function renderSidebar(workspaces: unknown[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(workspacesKey, workspaces);
  render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <SidebarProvider>
          <SidebarWorkspaces onCreate={vi.fn()} />
        </SidebarProvider>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

async function openActions(name: string) {
  const trigger = screen.getByRole("button", { name: `Actions for ${name}` });
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  fireEvent.keyDown(trigger, { key: "Enter" });
  return screen.findByRole("menuitem", { name: "Delete workspace" });
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  apiRequest.mockReset();
});
afterEach(cleanup);

describe("SidebarWorkspaces delete action", () => {
  it("is disabled for the only workspace", async () => {
    renderSidebar([workspace("w1", "Default", true)]);
    const item = await openActions("Default");
    expect(item.getAttribute("aria-disabled")).toBe("true");
  });

  it("is enabled for any workspace when another one exists", async () => {
    renderSidebar([workspace("w1", "Default", true), workspace("w2", "Research")]);
    const item = await openActions("Default");
    expect(item.getAttribute("aria-disabled")).toBeNull();
  });
});
