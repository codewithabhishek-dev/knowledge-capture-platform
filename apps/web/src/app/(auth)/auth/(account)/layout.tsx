import { Suspense, type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { AuthScreen } from "@/features/auth/auth-screen";
import { BrandLoader } from "@/components/shared/brand";

// The sign-in and create-account screen lives here, not in the two pages, so it stays mounted
// when the visitor switches between /auth/login and /auth/register. Page-level screens would
// be remounted by the route change and lose their state and transition.
export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={<BrandLoader />}>
        <AuthScreen />
      </Suspense>
      {children}
      <Toaster />
    </>
  );
}
