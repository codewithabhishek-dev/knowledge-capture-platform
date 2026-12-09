"use client";

import { useMemo } from "react";
import { assignTagColors, preferredColorIndex } from "@knowledge-capture/shared";
import { useTags } from "@/features/tags/use-tags";

/** Colour slot of a tag, from the shared tag list (same query as the sidebar, no extra request). */
export function useTagColorIndex(tagId: string): number {
  const { data: tags } = useTags();
  const colors = useMemo(() => (tags ? assignTagColors(tags) : undefined), [tags]);
  // Before the list loads (or for an id not in it) fall back to the id's preferred slot.
  return colors?.get(tagId) ?? preferredColorIndex(tagId);
}
