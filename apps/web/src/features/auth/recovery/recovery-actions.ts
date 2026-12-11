import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AuthResult } from "@/features/auth/auth-actions";

export const RECOVERY_CODE_LENGTH = 8;

const SERVICE_UNREACHABLE = "We could not reach the sign-in service. Check your connection and try again.";
const RATE_LIMITED = "Too many requests. Please wait a minute and try again.";
const CODE_REJECTED = "That code is invalid or has expired. Check the code or request a new one.";

interface SupabaseErrorLike {
  status?: number;
  code?: string;
}

function isRateLimited(error: SupabaseErrorLike): boolean {
  return error.status === 429 || error.code === "over_request_rate_limit" || error.code === "over_email_send_rate_limit";
}

/**
 * Asks Supabase to email a recovery code (the email template must render `{{ .Token }}`).
 * Supabase answers success for unknown addresses too, so the result never reveals whether
 * an account exists.
 */
export async function requestRecoveryCode(email: string): Promise<AuthResult> {
  try {
    const { error } = await createSupabaseBrowserClient().auth.resetPasswordForEmail(email.trim());
    if (!error) return { status: "success" };
    return {
      status: "error",
      message: isRateLimited(error) ? RATE_LIMITED : "We could not send a code right now. Please try again.",
    };
  } catch {
    return { status: "error", message: SERVICE_UNREACHABLE };
  }
}

/** Verifies the emailed code with Supabase; on success the recovery session is stored by the SDK. */
export async function verifyRecoveryCode(email: string, code: string): Promise<AuthResult> {
  try {
    const { error } = await createSupabaseBrowserClient().auth.verifyOtp({
      email: email.trim(),
      token: code,
      type: "recovery",
    });
    if (!error) return { status: "success" };
    return { status: "error", message: isRateLimited(error) ? RATE_LIMITED : CODE_REJECTED };
  } catch {
    return { status: "error", message: SERVICE_UNREACHABLE };
  }
}

/**
 * True only for a session created by an emailed one-time code (the session's "otp" authentication
 * method), so a normal password sign-in cannot reach the reset form, and neither can a bare URL visit.
 */
export async function hasRecoverySession(): Promise<boolean> {
  try {
    const { auth } = createSupabaseBrowserClient();
    const { data: sessionData, error: sessionError } = await auth.getSession();
    if (sessionError || !sessionData.session) return false;

    const { data, error } = await auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) return false;
    return data.currentAuthenticationMethods.some((entry) =>
      (typeof entry === "string" ? entry : entry.method) === "otp",
    );
  } catch {
    return false;
  }
}

/** Sets the new password on the recovery session. The session stays signed in afterwards. */
export async function updatePassword(password: string): Promise<AuthResult> {
  try {
    const { error } = await createSupabaseBrowserClient().auth.updateUser({ password });
    if (!error) return { status: "success" };
    if (isRateLimited(error)) return { status: "error", message: RATE_LIMITED };
    if (error.code === "same_password") {
      return { status: "error", message: "Choose a password you haven't used before." };
    }
    if (error.code === "weak_password") {
      return { status: "error", message: "That password is too weak. Try a longer one with a mix of characters." };
    }
    if (error.status === 401 || error.status === 403 || error.code === "session_not_found") {
      return { status: "error", message: "Your recovery session has expired. Please start again." };
    }
    return { status: "error", message: "We could not update your password. Please try again." };
  } catch {
    return { status: "error", message: SERVICE_UNREACHABLE };
  }
}
