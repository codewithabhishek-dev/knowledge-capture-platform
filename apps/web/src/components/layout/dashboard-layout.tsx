"use client";

import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { BackendBanner } from "@/components/layout/backend-banner";
import { CommandSearch } from "@/components/layout/command-search";
import { DashboardHeader } from "@/components/layout/dashboard-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { TagFormDialog } from "@/features/tags/tag-form-dialog";
import { CreateWorkspaceDialog } from "@/features/workspaces/create-workspace-dialog";
import type { AuthenticatedUser } from "@/types/auth";

interface DashboardLayoutProps {
  user: AuthenticatedUser;
  onSignOut: () => void;
  signingOut: boolean;
  signOutError: string;
  children: ReactNode;
}

export function DashboardLayout({
  user,
  onSignOut,
  signingOut,
  signOutError,
  children,
}: DashboardLayoutProps) {
  // Dialog visibility is local UI state; both the sidebar and header can open the search.
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = useState(false);
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);
  const [createTagOpen, setCreateTagOpen] = useState(false);

  return (
    <TooltipProvider>
      <SidebarProvider className="app-backdrop">
        <AppSidebar
          user={user}
          onSignOut={onSignOut}
          signingOut={signingOut}
          onOpenSearch={() => setSearchOpen(true)}
          onCreateWorkspace={() => setCreateWorkspaceOpen(true)}
          onCreateTag={() => setCreateTagOpen(true)}
        />
        <SidebarInset className="h-svh min-w-0 overflow-hidden bg-transparent">
          <DashboardHeader onOpenSearch={() => setSearchOpen(true)} />
          <BackendBanner />
          <main className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-[env(safe-area-inset-bottom)]">
            {signOutError && (
              <p role="alert" className="px-4 pt-4 text-sm text-destructive">
                {signOutError}
              </p>
            )}
            {/* Keyed by route so the fade-in plays on each navigation. */}
            <div key={pathname} className="page-enter lg:h-full">
              {children}
            </div>
          </main>
        </SidebarInset>
        <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} />
        <CreateWorkspaceDialog open={createWorkspaceOpen} onOpenChange={setCreateWorkspaceOpen} />
        <TagFormDialog open={createTagOpen} onOpenChange={setCreateTagOpen} />
        <Toaster />
      </SidebarProvider>
    </TooltipProvider>
  );
}
