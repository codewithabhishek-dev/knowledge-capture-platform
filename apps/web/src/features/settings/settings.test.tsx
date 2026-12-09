// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
const updateUser = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/supabase/client", () => ({ createSupabaseBrowserClient: () => ({ auth: { updateUser } }) }));
vi.mock("@/hooks/use-auth-session", () => ({
  useAuthSession: () => ({ user: { id: "u", email: "ada@example.test", name: "Ada", avatarUrl: null } }),
}));

import { AccountSettings } from "./account-settings";
import { WorkspaceSettings } from "./workspace-settings";

const wrap = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const openSecurity = () => fireEvent.click(screen.getByRole("button", { name: "Security" }));

afterEach(cleanup);
beforeEach(() => { apiRequest.mockReset(); updateUser.mockReset(); });

describe("AccountSettings", () => {
  it("saves a changed name through Supabase", async () => {
    updateUser.mockResolvedValue({ error: null });
    wrap(<AccountSettings />);
    const save = screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ada Lovelace" } });
    fireEvent.click(save);
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ data: { full_name: "Ada Lovelace" } }));
  });

  it("shows the service error when the update fails", async () => {
    updateUser.mockResolvedValue({ error: { message: "Session expired" } });
    wrap(<AccountSettings />);
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ada L" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Session expired");
  });

  it("shows the name and the read-only email, with only the name editable", () => {
    wrap(<AccountSettings />);
    expect(screen.getAllByText("ada@example.test").length).toBeGreaterThan(0);
    expect(screen.queryByLabelText("Email")).toBeNull();
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ada L" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect((screen.getByLabelText("Full name") as HTMLInputElement).value).toBe("Ada");
  });

  it("keeps password management in its own Security section", () => {
    wrap(<AccountSettings />);
    expect(screen.queryByLabelText("New password")).toBeNull();
    openSecurity();
    expect(screen.getByLabelText("New password")).toBeTruthy();
    expect(screen.queryByLabelText("Full name")).toBeNull();
    expect(screen.getByRole("button", { name: "Security" }).getAttribute("aria-current")).toBe("page");
  });

  it("can reveal and hide a password", () => {
    wrap(<AccountSettings />);
    openSecurity();
    const field = screen.getByLabelText("New password") as HTMLInputElement;
    expect(field.type).toBe("password");
    fireEvent.click(screen.getAllByRole("button", { name: "Show password" })[0]);
    expect(field.type).toBe("text");
  });

  it("rejects short and mismatched passwords without calling the service", () => {
    wrap(<AccountSettings />);
    openSecurity();
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(screen.getByRole("alert").textContent).toMatch(/at least 8/);
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "long-enough-1" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "different-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(screen.getByRole("alert").textContent).toMatch(/do not match/);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("changes the password", async () => {
    updateUser.mockResolvedValue({ error: null });
    wrap(<AccountSettings />);
    openSecurity();
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "long-enough-1" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "long-enough-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ password: "long-enough-1" }));
  });
});

describe("WorkspaceSettings", () => {
  const workspace = { id: "w1", name: "Research", description: "Old", is_default: true };

  it("renames a workspace with PATCH and clears an emptied description", async () => {
    apiRequest.mockImplementation(async (_path: string, init?: { method?: string }) => (init?.method === "PATCH" ? workspace : [workspace]));
    wrap(<WorkspaceSettings />);
    fireEvent.change(await screen.findByLabelText(/^Name/), { target: { value: "Reading" } });
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(apiRequest).toHaveBeenCalledWith("/workspaces/w1", { method: "PATCH", body: { name: "Reading", description: null } }),
    );
  });

  it("shows the API message when the name is taken", async () => {
    apiRequest.mockImplementation(async (_p: string, init?: { method?: string }) => {
      if (init?.method === "PATCH") throw new Error("A workspace with this name already exists");
      return [workspace];
    });
    wrap(<WorkspaceSettings />);
    fireEvent.change(await screen.findByLabelText(/^Name/), { target: { value: "Taken" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/already exists/);
  });

  it("validates an empty name locally", async () => {
    apiRequest.mockResolvedValue([workspace]);
    wrap(<WorkspaceSettings />);
    fireEvent.change(await screen.findByLabelText(/^Name/), { target: { value: " " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert").textContent).toMatch(/Enter a workspace name/);
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });
});
