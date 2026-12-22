import { API_URL } from "@/lib/api-request";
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

export type AccountLookup =
  | { status: "exists" }
  | { status: "missing" }
  | { status: "error"; message: string };

// A stalled lookup must end in a message the user can retry.
const LOOKUP_TIMEOUT_MS = 15_000;

/**
 * Asks the backend whether an account uses this email (Supabase's own reset call answers success
 * for unknown addresses, so it cannot tell us). Public endpoint, so no token is sent. This reveals
 * which addresses are registered; the backend rate-limits it per address.
 */
export async function checkAccountExists(email: string): Promise<AccountLookup> {
  try {
    const response = await fetch(`${API_URL}/accounts/exists`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim() }),
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    if (response.status === 429) return { status: "error", message: RATE_LIMITED };
    if (!response.ok) {
      return { status: "error", message: "We could not check that email right now. Please try again." };
    }
    const body = (await response.json()) as { exists?: unknown };
    if (typeof body.exists !== "boolean") {
      return { status: "error", message: "We could not check that email right now. Please try again." };
    }
    return { status: body.exists ? "exists" : "missing" };
  } catch {
    return { status: "error", message: SERVICE_UNREACHABLE };
  }
}

/**
 * Asks Supabase to email a recovery code (the email template must render `{{ .Token }}`).
 * Call it only for an address that `checkAccountExists` confirmed; on its own Supabase answers
 * success for unknown addresses too.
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
