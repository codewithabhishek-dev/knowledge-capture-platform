import { useId } from "react";
import { BRAND_MARK } from "@knowledge-capture/shared/brand";
import { cn } from "@/lib/utils";

/**
 * The brand mark. Decorative: pair it with visible or spoken text.
 * It is sized from the font so the K stands as tall as the lettering beside it.
 */
export function BrandMark({ className, animated = false }: { className?: string; animated?: boolean }) {
  const gradientId = useId();
  const { viewBox, strokeWidth, spine, arm, rows, rowWidth, gradient } = BRAND_MARK;

  return (
    <svg
      viewBox={viewBox}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-[1.15em] shrink-0", animated && "logo-animated", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" {...gradient}>
          <stop offset="0" className="[stop-color:var(--logo-from)]" />
          <stop offset="1" className="[stop-color:var(--logo-to)]" />
        </linearGradient>
      </defs>
      <path d={spine} pathLength={1} strokeWidth={strokeWidth} className="logo-spine stroke-(--logo-ink)" />
      {rows.map((row, index) => (
        <path key={row} d={row} strokeWidth={rowWidth} className={`logo-row-${index + 1} stroke-(--logo-rows)`} />
      ))}
      <path d={arm} pathLength={1} strokeWidth={strokeWidth} stroke={`url(#${gradientId})`} className="logo-arm" />
    </svg>
  );
}

/** The product name with the second word in the brand colour. */
export function BrandName() {
  return (
    <span>
      Knowledge <span className="text-(--logo-to)">Capture</span>
    </span>
  );
}

/** Full-area loading state: the mark drawing itself above a short message. */
export function BrandLoader({ message = "Loading...", className }: { message?: string; className?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("flex flex-1 flex-col items-center justify-center gap-3 p-6 text-sm text-muted-foreground", className)}
    >
      <BrandMark animated className="size-10" />
      {message}
    </div>
  );
}
