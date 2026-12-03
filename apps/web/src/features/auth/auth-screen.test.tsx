// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  router: { replace: vi.fn() },
  auth: {
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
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
  mocks.router.replace.mockReset();
  mocks.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  mocks.auth.signInWithPassword.mockResolvedValue({ error: null });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("AuthScreen", () => {
  it("shows field errors and does not call Supabase when the form is invalid", async () => {
    render(<AuthScreen initialMode="signin" />);
    const email = await screen.findByLabelText("Email");
    fireEvent.submit(email.closest("form")!);

    expect(await screen.findByText("Enter your email address.")).toBeTruthy();
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    expect(mocks.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("toggles password visibility", async () => {
    render(<AuthScreen initialMode="signin" />);
    const password = await screen.findByLabelText("Password");
    expect(password.getAttribute("type")).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password.getAttribute("type")).toBe("text");
  });

  it("switches between modes from one form, adding and removing fields", async () => {
    render(<AuthScreen initialMode="signin" />);
    expect(screen.queryByLabelText("Full name")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "Create account" }));
    expect(await screen.findByLabelText("Full name")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Create your account" })).toBeTruthy();
    expect(screen.queryByText("How will you use it?")).toBeNull();
    expect(window.location.pathname).toBe("/auth/register");

    fireEvent.click(screen.getByRole("tab", { name: "Sign in" }));
    await waitFor(() => expect(screen.queryByLabelText("Full name")).toBeNull());
    expect(window.location.pathname).toBe("/auth/login");
  });

  it("signs in and returns to the requested page", async () => {
    render(<AuthScreen initialMode="signin" />);
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "user@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret" } });
    fireEvent.submit(screen.getByLabelText("Password").closest("form")!);

    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/app"));
    expect(mocks.auth.signInWithPassword).toHaveBeenCalledWith({ email: "user@example.com", password: "secret" });
    expect(window.localStorage.getItem("auth.remembered-email")).toBe("user@example.com");
  });

  it("shows the service error returned by sign in", async () => {
    mocks.auth.signInWithPassword.mockResolvedValue({ error: new Error("Invalid login credentials") });
    render(<AuthScreen initialMode="signin" />);
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "user@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong" } });
    fireEvent.submit(screen.getByLabelText("Password").closest("form")!);

    expect((await screen.findByRole("alert")).textContent).toMatch(/invalid login credentials/i);
  });

  it("offers no social login buttons", async () => {
    render(<AuthScreen initialMode="signin" />);
    await screen.findByLabelText("Email");
    expect(screen.queryByRole("button", { name: /google|github/i })).toBeNull();
  });
});
