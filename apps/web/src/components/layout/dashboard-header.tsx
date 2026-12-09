"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Search } from "lucide-react";
import { ConnectExtensionTab } from "@/features/extension/connect-extension-tab";
import { Kbd } from "@/components/layout/kbd";
import { useShortcutLabel } from "@/components/layout/search-trigger";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { DASHBOARD_HOME, getCurrentNavTitle } from "@/lib/dashboard-navigation";

export function DashboardHeader({ onOpenSearch }: { onOpenSearch: () => void }) {
  const shortcut = useShortcutLabel();
  const pathname = usePathname();
  const title = getCurrentNavTitle(pathname);
  const isDashboardHome = pathname === DASHBOARD_HOME;

  return (
    <header className="relative z-10 flex h-14 shrink-0 items-center gap-2 border-b border-glass-border bg-glass-surface px-4 backdrop-blur-xl">
      <div className="flex min-w-0 items-center gap-2">
        <SidebarTrigger aria-label="Toggle sidebar" className="-ml-1 size-11 md:size-9" />
        <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
        <Breadcrumb>
          <BreadcrumbList className="flex-nowrap">
            {isDashboardHome ? (
              <BreadcrumbItem>
                <BreadcrumbPage>{title}</BreadcrumbPage>
              </BreadcrumbItem>
            ) : (
              <>
                <BreadcrumbItem className="hidden sm:inline-flex">
                  <BreadcrumbLink asChild>
                    <Link href={DASHBOARD_HOME}>Dashboard</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:block" />
                <BreadcrumbItem>
                  <BreadcrumbPage>{title}</BreadcrumbPage>
                </BreadcrumbItem>
              </>
            )}
          </BreadcrumbList>
        </Breadcrumb>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="ml-auto size-11 gap-2 bg-glass-field text-muted-foreground sm:size-auto sm:h-9"
        onClick={onOpenSearch}
        aria-label="Search"
        aria-keyshortcuts="Control+K Meta+K"
      >
        <Search aria-hidden="true" />
        <span className="hidden sm:inline">Search</span>
        <Kbd className="hidden sm:inline-block">{shortcut}</Kbd>
      </Button>
      <ConnectExtensionTab />
    </header>
  );
}
