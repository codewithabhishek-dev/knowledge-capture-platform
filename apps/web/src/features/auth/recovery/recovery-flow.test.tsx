// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  router: { replace: vi.fn(), push: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
  auth: {
    resetPasswordForEmail: vi.fn(),
    verifyOtp: vi.fn(),
    updateUser: vi.fn(),
    getSession: vi.fn(),
    mfa: { getAuthenticatorAssuranceLevel: vi.fn() },
  },
}));

vi.mock("next/navigation", () => ({ useRouter: () => mocks.router }));
vi.mock("sonner", () => ({ toast: mocks.toast, Toaster: () => null }));
vi.mock("@/lib/supabase/client", () => ({ createSupabaseBrowserClient: () => ({ auth: mocks.auth }) }));

import { ForgotPasswordForm } from "@/features/auth/recovery/forgot-password-form";
import { OtpInput } from "@/features/auth/recovery/otp-input";
import { ResetPasswordForm } from "@/features/auth/recovery/reset-password-form";
import { saveRecoveryRequest, readRecoveryRequest } from "@/features/auth/recovery/recovery-storage";
import { VerifyOtpForm } from "@/features/auth/recovery/verify-otp-form";

// The account lookup is a plain fetch to the backend, not a Supabase call.
const lookup = vi.fn();
const answerLookup = (exists: boolean) =>
  lookup.mockResolvedValue({ ok: true, status: 200, json: async () => ({ exists }) });

beforeEach(() => {
  window.sessionStorage.clear();
  vi.stubGlobal("fetch", lookup);
  answerLookup(true);
  mocks.auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  mocks.auth.verifyOtp.mockResolvedValue({ error: null });
  mocks.auth.updateUser.mockResolvedValue({ error: null });
  mocks.auth.getSession.mockResolvedValue({ data: { session: { user: {} } }, error: null });
  mocks.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
    data: { currentAuthenticationMethods: [{ method: "otp", timestamp: 1 }] },
    error: null,
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.useRealTimers();
});

const click = (name: RegExp | string) => fireEvent.click(screen.getByRole("button", { name }));
const digits = () => screen.getAllByRole("textbox") as HTMLInputElement[];
const codeValue = () => digits().map((box) => box.value).join("");

describe("ForgotPasswordForm", () => {
  function submitEmail(value: string) {
    fireEvent.change(screen.getByLabelText("Email"), { target: { value } });
    click("Send OTP");
  }

  it.each([["", "Enter your email address."], ["not-an-email", "Enter a valid email address"]])(
    "rejects %j without calling Supabase",
    (value, message) => {
      render(<ForgotPasswordForm />);
      submitEmail(value);
      expect(screen.getByText(new RegExp(message))).toBeTruthy();
      expect(mocks.auth.resetPasswordForEmail).not.toHaveBeenCalled();
    },
  );

  it("shows a loading state, sends the code, toasts a generic message and moves on", async () => {
    let finish: (value: { error: null }) => void = () => {};
    mocks.auth.resetPasswordForEmail.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<ForgotPasswordForm />);
    submitEmail(" ada@example.com ");

    const button = await screen.findByRole("button", { name: "Sending code..." });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    finish({ error: null });

    await waitFor(() => expect(mocks.router.push).toHaveBeenCalledWith("/auth/verify-reset-otp"));
    expect(mocks.auth.resetPasswordForEmail).toHaveBeenCalledWith("ada@example.com");
    expect(JSON.parse(lookup.mock.calls[0][1].body)).toEqual({ email: "ada@example.com" });
    expect(mocks.toast.success).toHaveBeenCalledWith("A verification code has been sent to your email.");
    expect(readRecoveryRequest()?.email).toBe("ada@example.com");
  });

  it("offers registration and sends no code when no account uses the email", async () => {
    answerLookup(false);
    render(<ForgotPasswordForm />);
    submitEmail("new@example.com");
    const alert = await screen.findByText(/No account uses this email/);
    expect(alert.textContent).toContain("Create an account");
    expect(screen.getByRole("link", { name: "Create an account" }).getAttribute("href")).toBe("/auth/register");
    expect(mocks.auth.resetPasswordForEmail).not.toHaveBeenCalled();
    expect(mocks.router.push).not.toHaveBeenCalled();
    expect(readRecoveryRequest()).toBeNull();
  });

  it("clears the registration notice when the email is edited", async () => {
    answerLookup(false);
    render(<ForgotPasswordForm />);
    submitEmail("new@example.com");
    await screen.findByText(/No account uses this email/);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "other@example.com" } });
    expect(screen.queryByText(/No account uses this email/)).toBeNull();
  });

  it.each([
    ["the backend answers 503", () => lookup.mockResolvedValue({ ok: false, status: 503, json: async () => ({}) }), /could not check/],
    ["the backend is rate limiting", () => lookup.mockResolvedValue({ ok: false, status: 429, json: async () => ({}) }), /Too many requests/],
    ["the answer is malformed", () => lookup.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) }), /could not check/],
    ["the backend is unreachable", () => lookup.mockRejectedValue(new TypeError("network")), /could not reach/],
  ])("shows an error and sends no code when %s", async (_name, arrange, message) => {
    arrange();
    render(<ForgotPasswordForm />);
    submitEmail("ada@example.com");
    expect((await screen.findByRole("alert")).textContent).toMatch(message);
    expect(mocks.auth.resetPasswordForEmail).not.toHaveBeenCalled();
    expect(mocks.router.push).not.toHaveBeenCalled();
  });

  it("does not re-send for the same email inside the cooldown", async () => {
    saveRecoveryRequest("ada@example.com");
    render(<ForgotPasswordForm />);
    submitEmail("ada@example.com");
    await waitFor(() => expect(mocks.router.push).toHaveBeenCalledWith("/auth/verify-reset-otp"));
    expect(mocks.auth.resetPasswordForEmail).not.toHaveBeenCalled();
    expect(lookup).not.toHaveBeenCalled();
  });

  it("stays on the page and shows an error when Supabase fails", async () => {
    mocks.auth.resetPasswordForEmail.mockResolvedValue({ error: { status: 500 } });
    render(<ForgotPasswordForm />);
    submitEmail("ada@example.com");
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("could not send"));
    expect(mocks.router.push).not.toHaveBeenCalled();
  });

  it("reports rate limiting", async () => {
    mocks.auth.resetPasswordForEmail.mockResolvedValue({ error: { status: 429, code: "over_email_send_rate_limit" } });
    render(<ForgotPasswordForm />);
    submitEmail("ada@example.com");
    expect(await screen.findByText(/Too many requests/)).toBeTruthy();
  });
});

describe("OtpInput", () => {
  function Harness({ initial = "" }: { initial?: string }) {
    const [value, setValue] = useState(initial);
    return <OtpInput value={value} onChange={setValue} />;
  }

  it("accepts digits only and advances focus", () => {
    render(<Harness />);
    fireEvent.change(digits()[0], { target: { value: "a" } });
    expect(codeValue()).toBe("");
    fireEvent.change(digits()[0], { target: { value: "4" } });
    expect(codeValue()).toBe("4");
    expect(document.activeElement).toBe(digits()[1]);
  });

  it("fills every box when a code is pasted, ignoring non-digits", () => {
    render(<Harness />);
    fireEvent.paste(digits()[0], { clipboardData: { getData: () => "12 34-56 78-9012" } });
    expect(codeValue()).toBe("12345678");
  });

  it("moves back and clears on Backspace, and supports arrow keys", () => {
    render(<Harness initial="12" />);
    digits()[2].focus();
    fireEvent.keyDown(digits()[2], { key: "Backspace" });
    expect(codeValue()).toBe("1");
    expect(document.activeElement).toBe(digits()[1]);
    fireEvent.keyDown(digits()[1], { key: "ArrowLeft" });
    expect(document.activeElement).toBe(digits()[0]);
    fireEvent.keyDown(digits()[0], { key: "ArrowRight" });
    expect(document.activeElement).toBe(digits()[1]);
  });
});

describe("VerifyOtpForm", () => {
  function enterCode(code: string) {
    fireEvent.paste(digits()[0], { clipboardData: { getData: () => code } });
  }

  it("sends a visitor without a pending request back to the email step", async () => {
    render(<VerifyOtpForm />);
    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/auth/forgot-password"));
  });

  it("shows the masked email and rejects an incomplete code", () => {
    saveRecoveryRequest("ada@example.com");
    render(<VerifyOtpForm />);
    expect(screen.getByText("ad•••@example.com")).toBeTruthy();
    enterCode("123");
    click("Verify OTP");
    expect(screen.getByRole("alert").textContent).toContain("8-digit");
    expect(mocks.auth.verifyOtp).not.toHaveBeenCalled();
  });

  it("verifies a valid code and continues to the new-password page", async () => {
    saveRecoveryRequest("ada@example.com");
    render(<VerifyOtpForm />);
    enterCode("12345678");
    click("Verify OTP");
    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/auth/reset-password"));
    expect(mocks.auth.verifyOtp).toHaveBeenCalledWith({ email: "ada@example.com", token: "12345678", type: "recovery" });
  });

  it("keeps the user on the page and allows another attempt after an invalid or expired code", async () => {
    mocks.auth.verifyOtp.mockResolvedValue({ error: { status: 403, code: "otp_expired" } });
    saveRecoveryRequest("ada@example.com");
    render(<VerifyOtpForm />);
    enterCode("12345678");
    click("Verify OTP");
    expect(await screen.findByText(/invalid or has expired/)).toBeTruthy();
    expect(mocks.router.replace).not.toHaveBeenCalledWith("/auth/reset-password");
    expect((screen.getByRole("button", { name: "Verify OTP" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("blocks a second submit while verification is running", async () => {
    mocks.auth.verifyOtp.mockReturnValue(new Promise(() => {}));
    saveRecoveryRequest("ada@example.com");
    render(<VerifyOtpForm />);
    enterCode("12345678");
    click("Verify OTP");
    const busy = await screen.findByRole("button", { name: "Verifying..." });
    fireEvent.click(busy);
    expect(mocks.auth.verifyOtp).toHaveBeenCalledTimes(1);
  });

  it("disables resend during the cooldown and re-enables it afterwards", async () => {
    vi.useFakeTimers();
    saveRecoveryRequest("ada@example.com", Date.now());
    render(<VerifyOtpForm />);
    const resend = screen.getByRole("button", { name: "Resend OTP" }) as HTMLButtonElement;
    expect(resend.disabled).toBe(true);
    expect(screen.getByRole("timer").textContent).toContain("60s");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(resend.disabled).toBe(false);
    expect(screen.queryByRole("timer")).toBeNull();
  });

  it("resends a code, restarts the cooldown and toasts", async () => {
    saveRecoveryRequest("ada@example.com", Date.now() - 120_000);
    render(<VerifyOtpForm />);
    click("Resend OTP");
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("A new verification code has been sent."));
    expect(mocks.auth.resetPasswordForEmail).toHaveBeenCalledWith("ada@example.com");
    expect((screen.getByRole("button", { name: "Resend OTP" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows an error when resending fails", async () => {
    mocks.auth.resetPasswordForEmail.mockResolvedValue({ error: { status: 429 } });
    saveRecoveryRequest("ada@example.com", Date.now() - 120_000);
    render(<VerifyOtpForm />);
    click("Resend OTP");
    expect(await screen.findByText(/Too many requests/)).toBeTruthy();
  });
});

describe("ResetPasswordForm", () => {
  function fill(password: string, confirmation: string) {
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: password } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: confirmation } });
    click("Reset Password");
  }

  it("redirects to the start when there is no session", async () => {
    mocks.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    render(<ResetPasswordForm />);
    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/auth/forgot-password"));
    expect(mocks.toast.error).toHaveBeenCalled();
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("refuses a session that did not come from an emailed code", async () => {
    mocks.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentAuthenticationMethods: [{ method: "password", timestamp: 1 }] },
      error: null,
    });
    render(<ResetPasswordForm />);
    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/auth/forgot-password"));
  });

  it("rejects a weak password and a mismatch without calling Supabase", async () => {
    render(<ResetPasswordForm />);
    await screen.findByLabelText("New password");
    fill("short", "short");
    expect(screen.getByText("Use at least 8 characters.")).toBeTruthy();
    fill("longenough1", "different1");
    expect(screen.getByText("Passwords do not match.")).toBeTruthy();
    expect(mocks.auth.updateUser).not.toHaveBeenCalled();
  });

  it("updates the password, keeps the session and goes to the dashboard", async () => {
    saveRecoveryRequest("ada@example.com");
    render(<ResetPasswordForm />);
    await screen.findByLabelText("New password");
    fill("longenough1", "longenough1");
    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/app"));
    expect(mocks.auth.updateUser).toHaveBeenCalledWith({ password: "longenough1" });
    expect(mocks.toast.success).toHaveBeenCalledWith("Your password has been updated.");
    expect(readRecoveryRequest()).toBeNull();
  });

  it("shows an error and stays when the recovery session expired mid-way", async () => {
    mocks.auth.updateUser.mockResolvedValue({ error: { status: 401 } });
    render(<ResetPasswordForm />);
    await screen.findByLabelText("New password");
    fill("longenough1", "longenough1");
    expect(await screen.findByText(/recovery session has expired/)).toBeTruthy();
    expect(mocks.router.replace).not.toHaveBeenCalledWith("/app");
  });

  it("surfaces a reused password", async () => {
    mocks.auth.updateUser.mockResolvedValue({ error: { status: 422, code: "same_password" } });
    render(<ResetPasswordForm />);
    await screen.findByLabelText("New password");
    fill("longenough1", "longenough1");
    expect(await screen.findByText(/haven't used before/)).toBeTruthy();
  });
});
