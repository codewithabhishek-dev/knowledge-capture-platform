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

import AccountLayout from "./(auth)/auth/(account)/layout";
import AppLayout from "./(app)/app/layout";
import ExtensionAuthorizationPage from "./(auth)/auth/extension/page";
import { AuthRouteGuard } from "@/features/auth/auth-route-guard";
import { resetBackendReadiness } from "@/lib/backend-readiness";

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

async function openSignOut() {
  const trigger = await screen.findByRole("button", { name: "Account menu" });
  fireEvent.keyDown(trigger, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Sign out" }));
}

function installDefaultAuthMocks() {
  mocks.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.auth.onAuthStateChange.mockReturnValue({
    data: { subscription: { unsubscribe: vi.fn() } },
  });
  mocks.auth.signInWithPassword.mockResolvedValue({ error: null });
  mocks.auth.signUp.mockResolvedValue({
    data: { session: { user: { id: "user-id", email: "user@example.com" } } },
    error: null,
  });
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
  resetBackendReadiness();
  // A fresh Response per call: the backend health check reads its body.
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(Response.json({ status: "ok" }))));
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("website authentication", () => {
  it("restores a Supabase session and returns to the local requested page", async () => {
    mocks.search = "next=%2Fauth%2Fextension%3Fstate%3Dtest";
    mocks.pathname = "/auth/login";
    mocks.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: "user-id", email: "user@example.com" } } },
      error: null,
    });

    render(
      <AuthRouteGuard>
        <AccountLayout>{null}</AccountLayout>
      </AuthRouteGuard>,
    );

    await waitFor(() => {
      expect(mocks.router.replace).toHaveBeenCalledWith("/auth/extension?state=test");
    });
  });

  it("creates an account and returns to the safe requested page without email confirmation", async () => {
    mocks.search = "next=%2Fauth%2Fextension%3Fstate%3Dtest";
    mocks.pathname = "/auth/register";
    render(<AccountLayout>{null}</AccountLayout>);
    await screen.findByRole("button", { name: /create account/i });

    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ada Lovelace" } });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password123" } });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(mocks.router.replace).toHaveBeenCalledWith("/auth/extension?state=test");
    });
    const signUpOptions = mocks.auth.signUp.mock.calls[0][0].options;
    expect(signUpOptions.data).toEqual({ full_name: "Ada Lovelace" });
    expect(signUpOptions).not.toHaveProperty("emailRedirectTo");
  });

  it("signs in after registration when Supabase does not return a session", async () => {
    mocks.auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    mocks.pathname = "/auth/register";
    render(<AccountLayout>{null}</AccountLayout>);
    await screen.findByRole("button", { name: /create account/i });

    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ada Lovelace" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "user@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password123" } });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(mocks.auth.signInWithPassword).toHaveBeenCalledWith({
        email: "user@example.com",
        password: "password123",
      });
      expect(mocks.router.replace).toHaveBeenCalledWith("/app");
    });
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
    await openSignOut();

    // The sidebar lists may also show their own error alerts (no API in this test), so find ours by text.
    const message = await screen.findByText(/could not sign you out/i);
    expect(message.getAttribute("role")).toBe("alert");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("clears the website session and sends a signed-out user to the landing page", async () => {
    mocks.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: "user-id", email: "user@example.com" } } },
      error: null,
    });

    render(
      <AppLayout>
        <p>Private workspace</p>
      </AppLayout>,
    );
    await openSignOut();

    await waitFor(() => {
      expect(mocks.auth.signOut).toHaveBeenCalled();
      expect(mocks.router.replace).toHaveBeenCalledWith("/");
    });
  });
});

describe("returning with a restored session", () => {
  it("wakes a sleeping backend before loading dashboard data", async () => {
    mocks.auth.getSession.mockResolvedValue({
      data: { session: { access_token: "website-access-token", user: { id: "user-id" } } },
      error: null,
    });
    let awake = false;
    const fetchMock = vi.fn(async (url: string) => {
      if (!awake) throw new TypeError("Failed to fetch");
      return Response.json(url.endsWith("/health") ? { status: "ok" } : []);
    });
    vi.stubGlobal("fetch", fetchMock);
    const dataRequests = () => fetchMock.mock.calls.filter(([url]) => !url.endsWith("/health"));

    render(
      <AppLayout>
        <p>Private workspace</p>
      </AppLayout>,
    );

    expect(await screen.findByText(/waking up/i, {}, { timeout: 4_000 })).toBeTruthy();
    expect(dataRequests()).toHaveLength(0);

    awake = true;
    await waitFor(() => expect(dataRequests().length).toBeGreaterThan(0), { timeout: 8_000 });
    await waitFor(() => expect(screen.queryByText(/waking up/i)).toBeNull());
    expect(mocks.router.replace).not.toHaveBeenCalled();
  }, 20_000);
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
