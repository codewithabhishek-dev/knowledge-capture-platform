import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";

// The toaster lives here because the dashboard's one is not mounted on these pages.
export default function RecoveryLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Toaster />
    </>
  );
}
