"use client";

import { Suspense, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { CloseSidebarOnNavigate } from "@/components/layout/close-sidebar-on-navigate";
import { SearchTrigger } from "@/components/layout/search-trigger";
import { SidebarTags } from "@/components/layout/sidebar-tags";
import { SidebarWorkspaces } from "@/components/layout/sidebar-workspaces";
import { UserMenu } from "@/components/layout/user-menu";
import { DASHBOARD_HOME, isNavItemActive, sidebarNavItems } from "@/lib/dashboard-navigation";
import type { AuthenticatedUser } from "@/types/auth";
import { BrandMark, BrandName } from "@/components/shared/brand";

interface AppSidebarProps {
  user: AuthenticatedUser;
  onSignOut: () => void;
  signingOut: boolean;
  onOpenSearch: () => void;
  onCreateWorkspace: () => void;
  onCreateTag: () => void;
}

export function AppSidebar({
  user,
  onSignOut,
  signingOut,
  onOpenSearch,
  onCreateWorkspace,
  onCreateTag,
}: AppSidebarProps) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();

  // On mobile the sidebar is a sheet over the page: close it after choosing a link or an action
  // (marked data-close-sidebar). Section toggles and row menus keep it open.
  function closeOnChoice(event: MouseEvent<HTMLElement>) {
    if (!isMobile) return;
    if ((event.target as Element).closest("a[href], [data-close-sidebar]")) setOpenMobile(false);
  }

  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
      <SidebarHeader onClick={closeOnChoice}>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="Knowledge Capture" asChild>
              <Link href={DASHBOARD_HOME}>
                <div className="flex aspect-square size-8 items-center justify-center text-base">
                  {/* The sidebar button forces 16px icons, so the mark's size is marked important. */}
                  <BrandMark className="size-[1.15em]!" />
                </div>
                <span className="truncate text-base font-bold tracking-tight">
                  <BrandName />
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarMenu>
          <SidebarMenuItem>
            <SearchTrigger onOpen={onOpenSearch} />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent onClick={closeOnChoice}>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu aria-label="Main navigation">
              {sidebarNavItems.map((item) => {
                const active = isNavItemActive(pathname, item.href);
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton asChild isActive={active} tooltip={item.title}>
                      <Link href={item.href} aria-current={active ? "page" : undefined}>
                        <item.icon aria-hidden="true" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {/* useSearchParams in the lists requires a Suspense boundary. */}
        <Suspense fallback={null}>
          <CloseSidebarOnNavigate />
          <SidebarWorkspaces onCreate={onCreateWorkspace} />
          <SidebarTags onCreate={onCreateTag} />
        </Suspense>
      </SidebarContent>
      <SidebarFooter>
        <UserMenu user={user} onSignOut={onSignOut} signingOut={signingOut} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
