// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pathname: "/",
  search: "",
  router: { replace: vi.fn() },
  auth: {
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => mocks.router,
  useSearchParams: () => new URLSearchParams(mocks.search),
}));

vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({ auth: mocks.auth }),
}));

import { AuthRouteGuard } from "./auth-route-guard";

beforeEach(() => {
  mocks.pathname = "/";
  mocks.search = "";
  mocks.router.replace.mockReset();
  mocks.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.auth.onAuthStateChange.mockReturnValue({
    data: { subscription: { unsubscribe: vi.fn() } },
  });
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  cleanup();
});

describe("AuthRouteGuard", () => {
  it("allows a visitor with no session to view the landing page", async () => {
    render(
      <AuthRouteGuard>
        <p>Public landing page</p>
      </AuthRouteGuard>,
    );

    expect(await screen.findByText("Public landing page")).toBeTruthy();
    expect(mocks.router.replace).not.toHaveBeenCalled();
  });

  it("redirects an authenticated visitor from the landing page to the dashboard", async () => {
    mocks.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: "user-id" } } },
      error: null,
    });

    render(
      <AuthRouteGuard>
        <p>Public landing page</p>
      </AuthRouteGuard>,
    );

    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/app"));
    expect(screen.queryByText("Public landing page")).toBeNull();
  });

  it("rechecks the session when browser navigation returns to a public page", async () => {
    mocks.pathname = "/app";
    const view = render(
      <AuthRouteGuard>
        <p>Public landing page</p>
      </AuthRouteGuard>,
    );

    mocks.pathname = "/";
    mocks.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: "user-id" } } },
      error: null,
    });
    view.rerender(
      <AuthRouteGuard>
        <p>Public landing page</p>
      </AuthRouteGuard>,
    );

    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/app"));
  });

  it("uses the current safe return path after navigation changes the query", async () => {
    mocks.pathname = "/auth/login";
    mocks.search = "next=%2Fauth%2Fextension%3Fstate%3Dtest";
    mocks.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: "user-id" } } },
      error: null,
    });

    render(
      <AuthRouteGuard>
        <p>Login page</p>
      </AuthRouteGuard>,
    );

    await waitFor(() =>
      expect(mocks.router.replace).toHaveBeenCalledWith("/auth/extension?state=test"),
    );
  });

  it("blocks public content when the session check fails", async () => {
    mocks.auth.getSession.mockRejectedValue(new Error("network failure"));

    render(
      <AuthRouteGuard>
        <p>Public landing page</p>
      </AuthRouteGuard>,
    );

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByText("Public landing page")).toBeNull();
  });

  it("keeps the page visible when switching between sign in and sign up", async () => {
    mocks.pathname = "/auth/login";
    const view = render(
      <AuthRouteGuard>
        <p>Account screen</p>
      </AuthRouteGuard>,
    );
    expect(await screen.findByText("Account screen")).toBeTruthy();

    mocks.pathname = "/auth/register";
    view.rerender(
      <AuthRouteGuard>
        <p>Account screen</p>
      </AuthRouteGuard>,
    );

    expect(screen.queryByText("Checking your sign-in status...")).toBeNull();
    expect(screen.getByText("Account screen")).toBeTruthy();
  });

  it("still redirects after switching if a session has appeared", async () => {
    mocks.pathname = "/auth/login";
    const view = render(
      <AuthRouteGuard>
        <p>Account screen</p>
      </AuthRouteGuard>,
    );
    await screen.findByText("Account screen");

    mocks.pathname = "/auth/register";
    mocks.auth.getSession.mockResolvedValue({ data: { session: { user: { id: "u" } } }, error: null });
    view.rerender(
      <AuthRouteGuard>
        <p>Account screen</p>
      </AuthRouteGuard>,
    );

    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/app"));
  });
});
