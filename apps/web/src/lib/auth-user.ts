import type { User } from "@supabase/supabase-js";
import type { AuthenticatedUser } from "@/types/auth";

function metadataString(user: User, key: string): string | null {
  const value = user.user_metadata?.[key];
  return typeof value === "string" && value.trim() ? value : null;
}

export function toAuthenticatedUser(user: User): AuthenticatedUser {
  return {
    id: user.id,
    email: user.email ?? null,
    name: metadataString(user, "full_name") ?? metadataString(user, "name"),
    avatarUrl: metadataString(user, "avatar_url"),
  };
}

export function getUserInitials(user: AuthenticatedUser): string {
  const source = user.name ?? user.email ?? "?";
  const words = source.split(/[\s@._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : source.slice(0, 2);
  return letters.toUpperCase();
}
