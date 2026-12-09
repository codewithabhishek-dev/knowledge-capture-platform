import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// Uses the semantic border/foreground tokens so the hint stays legible in both themes.
export function Kbd({ className, ...props }: ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "pointer-events-none rounded-md border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium text-secondary-foreground",
        className,
      )}
      {...props}
    />
  );
}
