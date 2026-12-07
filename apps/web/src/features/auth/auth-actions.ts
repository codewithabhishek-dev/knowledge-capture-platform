import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { FormValues } from "@/features/auth/validation";

export type AuthResult =
  | { status: "success" }
  | { status: "error"; message: string };

const SERVICE_UNREACHABLE = "We could not reach the sign-in service. Check your connection and try again.";

function callbackUrl(nextPath: string): string {
  const url = new URL("/auth/callback", window.location.origin);
  url.searchParams.set("next", nextPath);
  return url.toString();
}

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
        data: {
          full_name: values.fullName.trim(),
          ...(values.workspaceName.trim() && { workspace_name: values.workspaceName.trim() }),
        },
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

export async function sendPasswordReset(email: string): Promise<AuthResult> {
  try {
    const { error } = await createSupabaseBrowserClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: callbackUrl("/auth/login"),
    });
    return error ? { status: "error", message: error.message } : { status: "success" };
  } catch {
    return { status: "error", message: SERVICE_UNREACHABLE };
  }
}
