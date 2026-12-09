import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface DashboardSectionProps {
  id?: string;
  title: string;
  /** Header action (link or button); it stays visible while the body scrolls. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

// A titled section. On large screens it fills the height its grid cell gives it and only the
// body scrolls, so the title and action stay put; below that the page scrolls naturally.
export function DashboardSection({ id, title, action, className, children }: DashboardSectionProps) {
  const headingId = `${id ?? title.toLowerCase().replace(/\W+/g, "-")}-heading`;
  return (
    <section id={id} aria-labelledby={headingId} className={cn("flex min-h-0 min-w-0 scroll-mt-4 flex-col gap-3", className)}>
      <div className="flex shrink-0 items-center justify-between gap-2">
        <h2 id={headingId} className="text-base font-semibold">
          {title}
        </h2>
        {action}
      </div>
      <div className="scroll-subtle min-h-0 flex-1 lg:overflow-y-auto">{children}</div>
    </section>
  );
}
