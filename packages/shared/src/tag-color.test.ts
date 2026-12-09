import { describe, expect, it } from "vitest";
import { TAG_PALETTE_SIZE, assignTagColors, preferredColorIndex } from "./tag-color";

const make = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `id-${i}-${i * 7919}`, created_at: `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00Z` }));

describe("tag colours", () => {
  it("prefers the same in-range slot for the same id", () => {
    expect(preferredColorIndex("abc")).toBe(preferredColorIndex("abc"));
    for (const id of make(200).map((t) => t.id)) {
      const i = preferredColorIndex(id);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(TAG_PALETTE_SIZE);
    }
  });

  it("gives every tag a different colour up to the palette size", () => {
    const colors = assignTagColors(make(TAG_PALETTE_SIZE));
    expect(new Set(colors.values()).size).toBe(TAG_PALETTE_SIZE);
  });

  it("shares colours evenly once the palette is exhausted", () => {
    const counts = new Array(TAG_PALETTE_SIZE).fill(0);
    for (const c of assignTagColors(make(40)).values()) counts[c]++;
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
  });

  it("is independent of input order, and adding newer tags never recolours existing ones", () => {
    const tags = make(10);
    const base = assignTagColors(tags);
    expect(assignTagColors([...tags].reverse())).toEqual(base);
    const more = assignTagColors([...tags, ...make(14).slice(10).map((t) => ({ ...t, created_at: "2027-01-01T00:00:00Z" }))]);
    for (const [id, c] of base) expect(more.get(id)).toBe(c);
  });
});
