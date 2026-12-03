// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  router: { replace: vi.fn(), push: vi.fn() },
  auth: {
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    exchangeCodeForSession: vi.fn(),
    signOut: vi.fn(),
  },
  search: "",
  pathname: "/app",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  usePathname: () => mocks.pathname,
  useSearchParams: () => new URLSearchParams(mocks.search),
}));

vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({ auth: mocks.auth }),
}));

import LoginPage from "./(auth)/auth/login/page";
import RegisterPage from "./(auth)/auth/register/page";
import AppLayout from "./(app)/app/layout";
import ExtensionAuthorizationPage from "./(auth)/auth/extension/page";

const extensionId = "a".repeat(32);
const extensionState = "S".repeat(43);
const extensionParams = new URLSearchParams({
  client_id: extensionId,
  redirect_uri: `https://${extensionId}.chromiumapp.org/`,
  response_type: "code",
  code_challenge: "C".repeat(43),
  code_challenge_method: "S256",
  state: extensionState,
  scope: "capture:read capture:write",
});

function installDefaultAuthMocks() {
  mocks.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.auth.onAuthStateChange.mockReturnValue({
    data: { subscription: { unsubscribe: vi.fn() } },
  });
  mocks.auth.signInWithPassword.mockResolvedValue({ error: null });
  mocks.auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
  mocks.auth.exchangeCodeForSession.mockResolvedValue({ error: null });
  mocks.auth.signOut.mockResolvedValue({ error: null });
}

beforeEach(() => {
  mocks.search = "";
  mocks.pathname = "/app";
  mocks.router.replace.mockReset();
  mocks.router.push.mockReset();
  Object.values(mocks.auth).forEach((mock) => mock.mockReset());
  installDefaultAuthMocks();
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("website authentication", () => {
  it("restores a Supabase session and returns to the local requested page", async () => {
    mocks.search = "next=%2Fauth%2Fextension%3Fstate%3Dtest";
    mocks.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: "user-id", email: "user@example.com" } } },
      error: null,
    });

    render(<LoginPage />);

    await waitFor(() => {
      expect(mocks.router.replace).toHaveBeenCalledWith("/auth/extension?state=test");
    });
  });

  it("preserves the safe return path through registration and email confirmation", async () => {
    mocks.search = "next=%2Fauth%2Fextension%3Fstate%3Dtest";
    render(<RegisterPage />);
    await screen.findByRole("button", { name: /create account/i });

    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ada Lovelace" } });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password123" } });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    await screen.findByText(/check your email for a confirmation link/i);
    const signUpOptions = mocks.auth.signUp.mock.calls[0][0].options;
    expect(signUpOptions.data).toEqual({ full_name: "Ada Lovelace" });
    const callback = new URL(signUpOptions.emailRedirectTo);
    expect(callback.pathname).toBe("/auth/callback");
    expect(callback.searchParams.get("next")).toBe("/auth/extension?state=test");
  });

  it("redirects unauthenticated app routes to login with the original path", async () => {
    mocks.pathname = "/app/workspace";
    render(
      <AppLayout>
        <p>Private workspace</p>
      </AppLayout>,
    );

    await waitFor(() => {
      expect(mocks.router.replace).toHaveBeenCalledWith(
        "/auth/login?next=%2Fapp%2Fworkspace",
      );
    });
    expect(screen.queryByText("Private workspace")).toBeNull();
  });

  it("reports website logout failures without revoking extension sessions", async () => {
    mocks.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: "user-id", email: "user@example.com" } } },
      error: null,
    });
    mocks.auth.signOut.mockResolvedValue({ error: new Error("temporary error") });

    render(
      <AppLayout>
        <p>Private workspace</p>
      </AppLayout>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/could not sign you out/i);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("extension consent", () => {
  it("rejects malformed authorization requests before calling the backend", async () => {
    mocks.search = "client_id=attacker&redirect_uri=https%3A%2F%2Fattacker.example%2F";
    render(<ExtensionAuthorizationPage />);

    expect((await screen.findByRole("alert")).textContent).toMatch(/incomplete or invalid/i);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends a denial response only to the backend and reports backend errors", async () => {
    mocks.search = extensionParams.toString();
    mocks.auth.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: "website-access-token",
          user: { id: "user-id", email: "user@example.com" },
        },
      },
      error: null,
    });
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      json: async () => ({ detail: "Unregistered extension client or redirect URI" }),
    } as Response);

    render(<ExtensionAuthorizationPage />);
    await screen.findByText(/wants permission to use your account/i);
    fireEvent.click(screen.getByRole("button", { name: "Deny" }));

    await screen.findByRole("alert");
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/api/v1/extension/deny",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          client_id: extensionId,
          redirect_uri: `https://${extensionId}.chromiumapp.org/`,
          state: extensionState,
        }),
      }),
    );
    expect(screen.getByRole("alert").textContent).toMatch(/unregistered extension client/i);
  });

  it("sends the authenticated Supabase access token when the user approves", async () => {
    mocks.search = extensionParams.toString();
    mocks.auth.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: "website-access-token",
          user: { id: "user-id", email: "user@example.com" },
        },
      },
      error: null,
    });
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      json: async () => ({ detail: "Authorization server unavailable" }),
    } as Response);

    render(<ExtensionAuthorizationPage />);
    await screen.findByText(/wants permission to use your account/i);
    fireEvent.click(screen.getByRole("button", { name: /allow access/i }));

    await screen.findByRole("alert");
    const [url, options] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("http://localhost:8000/api/v1/extension/authorize");
    expect(options?.headers).toMatchObject({
      Authorization: "Bearer website-access-token",
    });
    expect(JSON.parse(String(options?.body))).toMatchObject({
      client_id: extensionId,
      code_challenge_method: "S256",
      state: extensionState,
    });
  });
});
