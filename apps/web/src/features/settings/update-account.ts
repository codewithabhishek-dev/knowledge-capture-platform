import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const SERVICE_UNREACHABLE = "We could not reach the sign-in service. Try again.";

/** Updates the signed-in user's profile name or password. Resolves to an error message, or null on success. */
export async function updateAccount(
  attributes: { data: { full_name: string } } | { password: string },
): Promise<string | null> {
  try {
    const { error } = await createSupabaseBrowserClient().auth.updateUser(attributes);
    return error?.message ?? null;
  } catch {
    return SERVICE_UNREACHABLE;
  }
}
