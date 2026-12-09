import type { Tag } from "./types";

// Must equal the number of `.tag-label[data-tag-color]` palette entries in tag-label.css.
export const TAG_PALETTE_SIZE = 12;

/** Preferred palette slot for a tag id (FNV-1a hash): the same id always prefers the same slot. */
export function preferredColorIndex(tagId: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < tagId.length; i++) {
    hash ^= tagId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % TAG_PALETTE_SIZE;
}

/**
 * Colour slot for every tag, computed from the tag list alone (nothing is stored), so it is the
 * same on every page, after a refresh, and on every device.
 *
 * Tags are processed oldest first. Each takes its preferred slot, or if older tags already use it,
 * the next least-used slot. So up to 12 tags all differ, and beyond that colours are shared evenly.
 * A tag's colour only depends on older tags, so adding tags never recolours existing ones;
 * deleting an older tag can recolour a newer tag only if it had been displaced by it.
 */
export function assignTagColors(tags: Pick<Tag, "id" | "created_at">[]): Map<string, number> {
  const ordered = [...tags].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  const usage = new Array<number>(TAG_PALETTE_SIZE).fill(0);
  const colors = new Map<string, number>();
  for (const tag of ordered) {
    const start = preferredColorIndex(tag.id);
    let chosen = start;
    // Walk from the preferred slot so ties resolve the same way every time.
    for (let step = 1; step < TAG_PALETTE_SIZE; step++) {
      const slot = (start + step) % TAG_PALETTE_SIZE;
      if (usage[slot] < usage[chosen]) chosen = slot;
    }
    usage[chosen]++;
    colors.set(tag.id, chosen);
  }
  return colors;
}
