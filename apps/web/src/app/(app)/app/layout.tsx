"use client";

import { Button } from "@/components/ui/button";
import { QueryProvider } from "@/components/providers/query-provider";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { useAuthSession } from "@/hooks/use-auth-session";
import { useSignOut } from "@/hooks/use-sign-out";

export default function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { user, loading, timedOut, retry } = useAuthSession();
  const { signOut, signingOut, error } = useSignOut();

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center" role="status" aria-live="polite">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
        <span className="sr-only">Checking your session...</span>
      </div>
    );
  }

  if (timedOut && !user) {
    return (
      <div
        className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center"
        role="alert"
      >
        <p className="text-sm text-muted-foreground">
          We could not check your session. Please check your connection and try again.
        </p>
        <Button onClick={retry}>Try again</Button>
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
