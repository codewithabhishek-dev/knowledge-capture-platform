/** Geometry of the brand mark, shared by the website and the extension popup. */
export const BRAND_MARK = {
  // Centred on the drawing, which is slightly wider on the right because of the rows.
  viewBox: "0.75 0 48 48",
  strokeWidth: 10,
  // Stem and lower leg as one continuous line, so the loader can draw it in a single pass.
  spine: "M9 7V41V24H20L36 40",
  arm: "M20 24L36 8",
  rows: ["M35.5 19.5H43", "M35.5 28.5H39"],
  rowWidth: 5,
  // The arm's gradient runs from the joint to the tip.
  gradient: { x1: 20, y1: 24, x2: 39, y2: 5 },
} as const;
