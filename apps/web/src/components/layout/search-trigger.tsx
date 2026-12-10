"use client";

import { useSyncExternalStore } from "react";
import { Search } from "lucide-react";
import { Kbd } from "@/components/layout/kbd";
import { SidebarMenuButton } from "@/components/ui/sidebar";

const subscribeNothing = () => () => {};

// "⌘K" on Apple platforms, "Ctrl K" elsewhere. The server render assumes Ctrl.
export function useShortcutLabel(): string {
  const isApple = useSyncExternalStore(
    subscribeNothing,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );
  return isApple ? "⌘K" : "Ctrl K";
}

// Sidebar search entry; collapses to an icon with the sidebar.
export function SearchTrigger({ onOpen }: { onOpen: () => void }) {
  const shortcut = useShortcutLabel();
  return (
    <SidebarMenuButton
      onClick={onOpen}
      data-close-sidebar
      tooltip={`Search (${shortcut})`}
      className="border border-sidebar-border bg-glass-field text-muted-foreground"
      aria-keyshortcuts="Control+K Meta+K"
    >
      <Search aria-hidden="true" />
      <span>Search</span>
      <Kbd className="ml-auto group-data-[collapsible=icon]:hidden">{shortcut}</Kbd>
    </SidebarMenuButton>
  );
}
