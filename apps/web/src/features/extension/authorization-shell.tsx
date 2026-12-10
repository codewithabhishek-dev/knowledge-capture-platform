import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Frosted-glass card over soft colour fields (the blur needs something behind it to show).
// The page is always dark (AppThemeProvider forces dark outside /app), so the fixed light-on-dark
// translucency here is intentional.
export function AuthorizationShell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main className="relative isolate flex flex-1 items-center justify-center overflow-hidden bg-[#08090a] px-4 py-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute top-[12%] left-[26%] size-80 rounded-full bg-[#7c9a6e]/55 blur-3xl" />
        <div className="absolute top-[30%] right-[24%] size-80 rounded-full bg-[#4f6bd8]/50 blur-3xl" />
        <div className="absolute bottom-[10%] left-[40%] size-72 rounded-full bg-[#b5668f]/45 blur-3xl" />
      </div>
      <section
        className={cn(
          "w-full max-w-md rounded-[1.75rem] border border-white/15 bg-white/[0.08] p-7 text-white shadow-[0_24px_64px_-12px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-2xl backdrop-saturate-150 sm:p-8",
          className,
        )}
      >
        {children}
      </section>
    </main>
  );
}
