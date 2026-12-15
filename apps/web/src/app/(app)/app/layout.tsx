"use client";

import { QueryProvider } from "@/components/providers/query-provider";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { useAuthSession } from "@/hooks/use-auth-session";
import { useSignOut } from "@/hooks/use-sign-out";

export default function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { user, loading } = useAuthSession();
  const { signOut, signingOut, error } = useSignOut();

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center" role="status" aria-live="polite">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
        <span className="sr-only">Checking your session...</span>
      </div>
    );
  }

  if (!user) return null;

  return (
    <QueryProvider userId={user.id}>
      <DashboardLayout user={user} onSignOut={signOut} signingOut={signingOut} signOutError={error}>
        {children}
      </DashboardLayout>
    </QueryProvider>
  );
}
