// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

beforeEach(() => {
  // jsdom does not implement scrollTo, which framer-motion calls while measuring.
  window.scrollTo = vi.fn();
  vi.stubGlobal(
    "matchMedia",
    (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }),
  );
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
});
