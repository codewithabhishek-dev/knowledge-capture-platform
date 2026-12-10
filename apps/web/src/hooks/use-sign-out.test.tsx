// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  signOut: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("@/lib/api-request", () => ({ apiRequest: mocks.apiRequest }));
vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({ auth: { signOut: mocks.signOut } }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace }) }));

import { useSignOut } from "./use-sign-out";
import { EXTENSION_CONNECTED_FLAG } from "@/features/extension/connection-flag";

function SignOutButton() {
  const { signOut, signingOut, error } = useSignOut();
  return (
    <div>
      <button type="button" disabled={signingOut} onClick={() => void signOut()}>Sign out</button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

afterEach(cleanup);
beforeEach(() => {
  localStorage.clear();
  mocks.apiRequest.mockReset().mockResolvedValue({ revoked_sessions: 1, cancelled_authorizations: 0 });
  mocks.signOut.mockReset().mockResolvedValue({ error: null });
  mocks.replace.mockReset();
});

describe("useSignOut", () => {
  it("does not revoke extension sessions when no extension connection is present", async () => {
    render(<SignOutButton />);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/"));
    expect(mocks.apiRequest).not.toHaveBeenCalled();
  });

  it("revokes extension sessions before ending the website session", async () => {
    localStorage.setItem(EXTENSION_CONNECTED_FLAG, "1");
    render(<SignOutButton />);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/"));
    expect(mocks.apiRequest).toHaveBeenCalledWith("/extension/sessions/revoke", { method: "POST" });
    expect(mocks.apiRequest.mock.invocationCallOrder[0]).toBeLessThan(mocks.signOut.mock.invocationCallOrder[0]);
    expect(localStorage.getItem(EXTENSION_CONNECTED_FLAG)).toBeNull();
  });

  it("keeps the website signed in if extension revocation fails", async () => {
    localStorage.setItem(EXTENSION_CONNECTED_FLAG, "1");
    mocks.apiRequest.mockRejectedValueOnce(new Error("offline"));
    render(<SignOutButton />);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect((await screen.findByRole("alert")).textContent).toContain("We could not disconnect the browser extension");
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(localStorage.getItem(EXTENSION_CONNECTED_FLAG)).toBe("1");
  });
});
