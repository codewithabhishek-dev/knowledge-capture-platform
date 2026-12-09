// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import type { Workspace } from "@knowledge-capture/shared";
import { DeleteWorkspaceDialog } from "./delete-workspace-dialog";
import { workspacesKey } from "./use-workspaces";

const workspace = { id: "w1", name: "Research", is_default: false } as Workspace;

function setup(ws = workspace) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const spy = vi.spyOn(client, "invalidateQueries");
  const onOpenChange = vi.fn();
  const onDeleted = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <DeleteWorkspaceDialog workspace={ws} open onOpenChange={onOpenChange} onDeleted={onDeleted} />
    </QueryClientProvider>,
  );
  return { spy, onOpenChange, onDeleted };
}

beforeEach(() => {
  apiRequest.mockReset();
});
afterEach(cleanup);

describe("DeleteWorkspaceDialog", () => {
  it("names the workspace and deletes only after confirmation, then refreshes the workspace list", async () => {
    apiRequest.mockResolvedValue(undefined);
    const { spy, onOpenChange, onDeleted } = setup();
    expect(screen.getByText("Research")).toBeTruthy();
    expect(apiRequest).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete workspace" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(workspace));
    expect(apiRequest).toHaveBeenCalledWith("/workspaces/w1", { method: "DELETE" });
    expect(spy).toHaveBeenCalledWith({ queryKey: workspacesKey });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("shows the API's conflict message and stays open when the workspace still has captures", async () => {
    apiRequest.mockRejectedValue(new Error("Workspace contains captures and cannot be deleted"));
    const { onOpenChange, onDeleted } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Delete workspace" }));
    expect((await screen.findByRole("alert")).textContent).toContain("contains captures");
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("tells the user a default workspace is replaced", () => {
    setup({ ...workspace, is_default: true });
    expect(screen.getByText(/becomes your default/)).toBeTruthy();
  });
});
