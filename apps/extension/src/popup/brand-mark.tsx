import { BRAND_MARK } from "@knowledge-capture/shared/brand";

/** The brand mark, as on the website. Decorative: pair it with visible or spoken text. */
export function BrandMark({ animated = false }: { animated?: boolean }) {
  const { viewBox, strokeWidth, spine, arm, rows, rowWidth, gradient } = BRAND_MARK;
  // One popup shows at most the header mark and the loader, which need distinct gradient ids.
  const gradientId = animated ? "brand-arm-animated" : "brand-arm";

  return (
    <svg
      viewBox={viewBox}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={animated ? "brand-mark logo-animated" : "brand-mark"}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" {...gradient}>
          <stop offset="0" style={{ stopColor: "var(--logo-from)" }} />
          <stop offset="1" style={{ stopColor: "var(--logo-to)" }} />
        </linearGradient>
      </defs>
      <path d={spine} pathLength={1} strokeWidth={strokeWidth} stroke="var(--logo-ink)" className="logo-spine" />
      {rows.map((row, index) => (
        <path key={row} d={row} strokeWidth={rowWidth} stroke="var(--logo-rows)" className={`logo-row-${index + 1}`} />
      ))}
      <path d={arm} pathLength={1} strokeWidth={strokeWidth} stroke={`url(#${gradientId})`} className="logo-arm" />
    </svg>
  );
}
