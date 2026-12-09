"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ThemeProvider } from "next-themes";

// Marketing and auth pages are designed dark-only, so they stay dark; the signed-in area
// (/app) follows the user's saved choice (light, dark or system).
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const forcedTheme = pathname.startsWith("/app") ? undefined : "dark";

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      forcedTheme={forcedTheme}
      storageKey="theme"
    >
      {children}
    </ThemeProvider>
  );
}
