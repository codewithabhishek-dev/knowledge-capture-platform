import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// 72rem keeps line lengths readable on wide screens while using full width on small ones.
export function PageContainer({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-6xl space-y-6 p-4 md:p-6", className)}>{children}</div>;
}
