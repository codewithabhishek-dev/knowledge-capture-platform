"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Hash, Plus, Settings2, Star } from "lucide-react";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { SidebarListSection } from "@/components/layout/sidebar-list-section";
import { favouritesFirst, useTags } from "@/features/tags/use-tags";
import { isNavItemActive, tagHref } from "@/lib/dashboard-navigation";

export function SidebarTags({ onCreate }: { onCreate: () => void }) {
  const pathname = usePathname();
  // Captures can be filtered by several tags at once; every selected tag is highlighted.
  const activeIds = useSearchParams().getAll("tag");
  const { data, isLoading, error, refetch } = useTags();
  const managing = isNavItemActive(pathname, "/app/tags");

  return (
    <SidebarListSection
      title="Tags"
      isLoading={isLoading}
      error={error}
      onRetry={() => void refetch()}
      isEmpty={!data?.length}
      emptyText="No tags yet."
      action={{ label: "Create tag", icon: <Plus />, onClick: onCreate }}
      footer={
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="sm" isActive={managing} tooltip="Manage tags">
              <Link href="/app/tags" aria-current={managing ? "page" : undefined}>
                <Settings2 aria-hidden="true" className="text-muted-foreground" />
                <span>Manage tags</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      }
    >
      {favouritesFirst(data ?? []).map((tag) => {
        const active = pathname === "/app/captures" && activeIds.includes(tag.id);
        return (
          <SidebarMenuItem key={tag.id}>
            <SidebarMenuButton asChild isActive={active} size="sm" tooltip={tag.name}>
              <Link href={tagHref(tag.id)} aria-current={active ? "page" : undefined}>
                {tag.is_favorite ? (
                  <Star aria-hidden="true" className="fill-current text-amber-500" />
                ) : (
                  <Hash aria-hidden="true" className="text-muted-foreground" />
                )}
                <span>{tag.name}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarListSection>
  );
}
