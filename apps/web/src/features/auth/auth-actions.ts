import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { FormValues } from "@/features/auth/validation";

export type AuthResult =
  | { status: "success" }
  | { status: "error"; message: string }
  /** Abandoned before anything was sent, e.g. the visitor switched forms while waiting. */
  | { status: "cancelled" };

const SERVICE_UNREACHABLE = "We could not reach the sign-in service. Check your connection and try again.";

export async function signInWithEmail(values: FormValues): Promise<AuthResult> {
  try {
    const { error } = await createSupabaseBrowserClient().auth.signInWithPassword({
      email: values.email.trim(),
      password: values.password,
    });
    return error ? { status: "error", message: error.message } : { status: "success" };
  } catch {
    return { status: "error", message: SERVICE_UNREACHABLE };
  }
}

export async function signUpWithEmail(values: FormValues): Promise<AuthResult> {
  try {
    const { data, error } = await createSupabaseBrowserClient().auth.signUp({
      email: values.email.trim(),
      password: values.password,
      options: {
        // Stored in Supabase user metadata; nothing in the backend reads it yet.
        data: { full_name: values.fullName.trim() },
      },
    });
    if (error) return { status: "error", message: error.message };
    if (data.session) return { status: "success" };

    const { error: signInError } = await createSupabaseBrowserClient().auth.signInWithPassword({
      email: values.email.trim(),
      password: values.password,
    });
    if (!signInError) return { status: "success" };

    return {
      status: "error",
      message: "Account created, but email confirmation is still enabled in Supabase. Disable it in Supabase Auth settings.",
    };
  } catch {
    return { status: "error", message: SERVICE_UNREACHABLE };
  }
}

/**
 * Starts Google sign-in. Success means the browser is being sent to Google (the page unloads);
 * the session is created later by /auth/callback. New Google users get their Supabase account
 * on first sign-in, so sign-in and sign-up share this one call.
 */
export async function signInWithGoogle(nextPath: string): Promise<AuthResult> {
  try {
    const callback = new URL("/auth/callback", window.location.origin);
    // The callback sends the user on to `next` (the dashboard, or the extension consent page).
    callback.searchParams.set("next", nextPath);
    const { error } = await createSupabaseBrowserClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback.toString() },
    });
    return error ? { status: "error", message: error.message } : { status: "success" };
  } catch {
    return { status: "error", message: SERVICE_UNREACHABLE };
  }
}
