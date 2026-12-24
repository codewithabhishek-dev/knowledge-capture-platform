// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pathname: "/auth/login",
  router: { replace: vi.fn() },
  auth: {
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    signInWithOAuth: vi.fn(),
  },
  toastError: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { error: mocks.toastError } }));

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  usePathname: () => mocks.pathname,
  useSearchParams: () => new URLSearchParams(""),
}));
vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({ auth: mocks.auth }),
}));

import { AuthScreen } from "@/features/auth/auth-screen";
import { resetBackendReadiness, WAKE_TIMEOUT_MS } from "@/lib/backend-readiness";

const healthy = () => Promise.resolve(Response.json({ status: "ok" }));
const asleep = () => Promise.reject(new TypeError("Failed to fetch"));
const health = vi.fn<typeof fetch>();

function fillCredentials(password = "secret") {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "user@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  fireEvent.submit(screen.getByLabelText("Password").closest("form")!);
}

beforeEach(() => {
  // jsdom does not implement scrollTo, which framer-motion calls while measuring.
  window.scrollTo = vi.fn();
  vi.stubGlobal(
    "matchMedia",
    (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }),
  );
  resetBackendReadiness();
  health.mockReset();
  health.mockImplementation(healthy);
  vi.stubGlobal("fetch", health);
  mocks.auth.signUp.mockReset();
  mocks.auth.signUp.mockResolvedValue({ data: { session: {} }, error: null });
  mocks.auth.signInWithPassword.mockReset();
  mocks.pathname = "/auth/login";
  mocks.router.replace.mockReset();
  mocks.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  mocks.auth.signInWithPassword.mockResolvedValue({ error: null });
  mocks.auth.signInWithOAuth.mockReset();
  mocks.auth.signInWithOAuth.mockResolvedValue({ error: null });
  mocks.toastError.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("AuthScreen", () => {
  it("shows field errors and does not call Supabase when the form is invalid", async () => {
    render(<AuthScreen />);
    const email = await screen.findByLabelText("Email");
    fireEvent.submit(email.closest("form")!);

    expect(await screen.findByText("Enter your email address.")).toBeTruthy();
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    expect(mocks.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("toggles password visibility", async () => {
    render(<AuthScreen />);
    const password = await screen.findByLabelText("Password");
    expect(password.getAttribute("type")).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password.getAttribute("type")).toBe("text");
  });

  it("switches between modes by navigating, adding and removing fields", async () => {
    const { rerender } = render(<AuthScreen />);
    expect(screen.queryByLabelText("Full name")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "Create account" }));
    // The URL drives the mode, so the screen only changes once the router reports the new path.
    expect(mocks.router.replace).toHaveBeenCalledWith("/auth/register");
    mocks.pathname = "/auth/register";
    rerender(<AuthScreen />);
    expect(await screen.findByLabelText("Full name")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Create your account" })).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Sign in" }));
    expect(mocks.router.replace).toHaveBeenLastCalledWith("/auth/login");
    mocks.pathname = "/auth/login";
    rerender(<AuthScreen />);
    await waitFor(() => expect(screen.queryByLabelText("Full name")).toBeNull());
  });

  it("signs in and returns to the requested page", async () => {
    render(<AuthScreen />);
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "user@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret" } });
    fireEvent.submit(screen.getByLabelText("Password").closest("form")!);

    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/app"));
    expect(mocks.auth.signInWithPassword).toHaveBeenCalledWith({ email: "user@example.com", password: "secret" });
    expect(window.localStorage.getItem("auth.remembered-email")).toBe("user@example.com");
  });

  it("shows the service error returned by sign in", async () => {
    mocks.auth.signInWithPassword.mockResolvedValue({ error: new Error("Invalid login credentials") });
    render(<AuthScreen />);
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "user@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong" } });
    fireEvent.submit(screen.getByLabelText("Password").closest("form")!);

    expect((await screen.findByRole("alert")).textContent).toMatch(/invalid login credentials/i);
  });

  it("offers Google as the only social login", async () => {
    render(<AuthScreen />);
    await screen.findByLabelText("Email");
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /github/i })).toBeNull();
  });

  describe("Continue with Google", () => {
    it.each(["/auth/login", "/auth/register"])("starts Google sign-in on %s", async (path) => {
      mocks.pathname = path;
      render(<AuthScreen />);

      fireEvent.click(await screen.findByRole("button", { name: "Continue with Google" }));

      await waitFor(() => expect(mocks.auth.signInWithOAuth).toHaveBeenCalledTimes(1));
      expect(mocks.auth.signInWithOAuth).toHaveBeenCalledWith({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback?next=%2Fapp` },
      });
      expect(screen.getByText("OR")).toBeTruthy();
    });

    it("ignores repeated clicks while the redirect to Google is starting", async () => {
      render(<AuthScreen />);
      const button = await screen.findByRole("button", { name: "Continue with Google" });

      fireEvent.click(button);
      fireEvent.click(button);

      await waitFor(() => expect(mocks.auth.signInWithOAuth).toHaveBeenCalledTimes(1));
      expect((button as HTMLButtonElement).disabled).toBe(true);
    });

    it("shows a toast and re-enables the button when Google sign-in cannot start", async () => {
      mocks.auth.signInWithOAuth.mockResolvedValue({ error: { message: "Provider is not enabled" } });
      render(<AuthScreen />);
      const button = await screen.findByRole("button", { name: "Continue with Google" });

      fireEvent.click(button);

      await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith("Provider is not enabled"));
      expect((button as HTMLButtonElement).disabled).toBe(false);
    });
  });

  describe("while the backend is asleep", () => {
    async function renderAsleep(path = "/auth/login") {
      mocks.pathname = path;
      health.mockImplementation(asleep);
      const view = render(<AuthScreen />);
      await screen.findByLabelText("Email");
      vi.useFakeTimers();
      return view;
    }
    const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

    it("holds sign-in until the backend answers, then signs in once", async () => {
      await renderAsleep();
      fillCredentials();
      await tick(0);

      expect(button("Waking up server...").disabled).toBe(true);
      expect(button("Continue with Google").disabled).toBe(true);
      fireEvent.submit(screen.getByLabelText("Password").closest("form")!);
      expect(mocks.auth.signInWithPassword).not.toHaveBeenCalled();

      health.mockImplementation(healthy);
      await tick(1_000);
      expect(mocks.auth.signInWithPassword).toHaveBeenCalledTimes(1);
      expect(mocks.router.replace).toHaveBeenCalledWith("/app");
    });

    it("holds registration until the backend answers, then registers once", async () => {
      await renderAsleep("/auth/register");
      fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Test User" } });
      fillCredentials("a-long-Passw0rd!");
      await tick(0);
      expect(mocks.auth.signUp).not.toHaveBeenCalled();

      health.mockImplementation(healthy);
      await tick(1_000);
      expect(mocks.auth.signUp).toHaveBeenCalledTimes(1);
    });

    it("holds Google sign-in until the backend answers", async () => {
      await renderAsleep();
      fireEvent.click(button("Continue with Google"));
      await tick(0);
      expect(button("Waking up server...").disabled).toBe(true);
      expect(mocks.auth.signInWithOAuth).not.toHaveBeenCalled();

      health.mockImplementation(healthy);
      await tick(1_000);
      expect(mocks.auth.signInWithOAuth).toHaveBeenCalledTimes(1);
    });

    it("offers another try after the timeout without calling Supabase", async () => {
      await renderAsleep();
      fillCredentials();
      await tick(WAKE_TIMEOUT_MS);

      expect(screen.getByRole("alert").textContent).toContain("taking longer than expected");
      expect(button("Try again").disabled).toBe(false);
      expect(mocks.auth.signInWithPassword).not.toHaveBeenCalled();
    });

    it.each(["switching forms", "leaving the screen"])("abandons the sign-in on %s", async (how) => {
      const view = await renderAsleep();
      fillCredentials();
      await tick(0);

      if (how === "switching forms") fireEvent.click(screen.getByRole("tab", { name: "Create account" }));
      else view.unmount();
      health.mockImplementation(healthy);
      await tick(WAKE_TIMEOUT_MS);

      expect(mocks.auth.signInWithPassword).not.toHaveBeenCalled();
      expect(health).toHaveBeenCalledTimes(1);
    });
  });

  it("does not repeat a sign-in that Supabase rejected", async () => {
    mocks.auth.signInWithPassword.mockResolvedValue({ error: new Error("Invalid login credentials") });
    render(<AuthScreen />);
    await screen.findByLabelText("Email");
    fillCredentials("wrong");

    expect((await screen.findByRole("alert")).textContent).toMatch(/invalid login credentials/i);
    expect(mocks.auth.signInWithPassword).toHaveBeenCalledTimes(1);
  });
});
