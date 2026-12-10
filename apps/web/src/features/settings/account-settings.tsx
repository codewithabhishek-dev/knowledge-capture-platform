"use client";

import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ProfileSettings } from "@/features/settings/profile-settings";
import { SecuritySettings } from "@/features/settings/security-settings";
import { useAuthSession } from "@/hooks/use-auth-session";
import { getUserInitials } from "@/lib/auth-user";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "profile", label: "Profile" },
  { id: "security", label: "Security" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function AccountSettings() {
  const { user } = useAuthSession();
  const [tab, setTab] = useState<TabId>("profile");
  if (!user) return null;

  return (
    <div>
      <div className="flex items-center gap-4 px-5 pt-6 md:px-6">
        <Avatar className="size-14 rounded-md after:rounded-md">
          {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" />}
          <AvatarFallback className="rounded-md text-base">{getUserInitials(user)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold tracking-tight">{user.name || user.email}</h2>
          {user.name && <p className="truncate text-sm text-muted-foreground">{user.email}</p>}
        </div>
      </div>

      {/* Two sections, so plain buttons with aria-current instead of a second tabs system. */}
      <nav aria-label="Account sections" className="mt-5 flex gap-1 border-b border-border px-5 md:px-6">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-current={tab === id ? "page" : undefined}
            className={cn(
              "-mb-px h-11 border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground md:h-10",
              tab === id && "border-foreground text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="px-5 py-5 md:px-6">
        {tab === "profile" ? (
          // Keyed by name so the field follows the saved value after Supabase reports the update.
          <ProfileSettings key={user.name ?? ""} name={user.name ?? ""} email={user.email ?? ""} />
        ) : (
          <SecuritySettings />
        )}
      </div>
    </div>
  );
}
