// @vitest-environment jsdom

import { StrictMode } from "react";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: "",
  router: { replace: vi.fn() },
  exchangeCodeForSession: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  useSearchParams: () => new URLSearchParams(mocks.query),
}));
vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({ auth: { exchangeCodeForSession: mocks.exchangeCodeForSession, getSession: mocks.getSession } }),
}));

import AuthCallbackPage from "./page";

beforeEach(() => {
  mocks.router.replace.mockReset();
  mocks.exchangeCodeForSession.mockReset();
  mocks.exchangeCodeForSession.mockResolvedValue({ error: null });
  mocks.getSession.mockResolvedValue({ data: { session: null } });
});
afterEach(cleanup);

describe("auth callback", () => {
  it("exchanges the code for a session and continues to the requested page", async () => {
    mocks.query = "code=abc1&next=%2Fapp%2Fcaptures";
    render(<AuthCallbackPage />);

    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/app/captures"));
    expect(mocks.exchangeCodeForSession).toHaveBeenCalledWith("abc1");
  });

  it("does not follow an external next target", async () => {
    mocks.query = "code=abc2&next=https%3A%2F%2Fevil.example";
    render(<AuthCallbackPage />);

    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/app"));
  });

  it("returns to sign-in when the provider refused, such as a cancelled Google consent", async () => {
    mocks.query = "error=access_denied&error_description=User+cancelled";
    render(<AuthCallbackPage />);

    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/auth/login?error=oauth"));
    expect(mocks.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("keeps the next path when the provider refuses", async () => {
    const next = "/auth/extension?client_id=abc&state=xyz";
    mocks.query = `error=access_denied&next=${encodeURIComponent(next)}`;
    render(<AuthCallbackPage />);

    await waitFor(() =>
      expect(mocks.router.replace).toHaveBeenCalledWith(
        `/auth/login?error=oauth&next=${encodeURIComponent(next)}`,
      ),
    );
  });

  it("does not exchange the code again when the client already created the session", async () => {
    mocks.query = "code=abc3";
    mocks.getSession.mockResolvedValue({ data: { session: { access_token: "t" } } });
    render(<AuthCallbackPage />);

    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/app"));
    expect(mocks.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("uses a code only once, even when effects run twice (Strict Mode)", async () => {
    mocks.query = "code=abc4";
    render(
      <StrictMode>
        <AuthCallbackPage />
      </StrictMode>,
    );

    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/app"));
    expect(mocks.exchangeCodeForSession).toHaveBeenCalledTimes(1);
  });

  it("shows the expired message when no session can be created", async () => {
    mocks.query = "code=abc5";
    mocks.exchangeCodeForSession.mockResolvedValue({ error: { message: "invalid" } });
    const { findByRole } = render(<AuthCallbackPage />);

    expect((await findByRole("alert")).textContent).toContain("invalid or has expired");
    expect(mocks.router.replace).not.toHaveBeenCalled();
  });
});
