"use client";

import type { ReactNode } from "react";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { DashboardHeader } from "@/components/layout/dashboard-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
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
  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar user={user} onSignOut={onSignOut} signingOut={signingOut} />
        <SidebarInset className="min-w-0">
          <DashboardHeader />
          <main className="flex-1">
            {signOutError && (
              <p role="alert" className="px-4 pt-4 text-sm text-destructive">
                {signOutError}
              </p>
            )}
            {children}
          </main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
