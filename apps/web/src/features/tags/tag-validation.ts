import type { Tag } from "@knowledge-capture/shared";

// Mirrors the backend TagName: 1-100 characters after trimming, no control characters
// (newlines, tabs, NUL). Names are unique per user ignoring case.
export const MAX_TAG_NAME_LENGTH = 100;
const CONTROL_CHARACTERS = /[\x00-\x1f\x7f]/;

/**
 * Returns an error message, or undefined when the name is acceptable. `existing` gives an
 * early duplicate hint; the backend stays the authority and answers 409 for a real conflict.
 * `ignoreId` excludes the tag being renamed from the duplicate check.
 */
export function validateTagName(name: string, existing: Tag[] = [], ignoreId?: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return "Enter a tag name.";
  if (trimmed.length > MAX_TAG_NAME_LENGTH) return `Keep the name under ${MAX_TAG_NAME_LENGTH} characters.`;
  if (CONTROL_CHARACTERS.test(trimmed)) return "Tag names cannot contain line breaks or control characters.";
  const lower = trimmed.toLowerCase();
  if (existing.some((tag) => tag.id !== ignoreId && tag.name.toLowerCase() === lower)) {
    return "A tag with this name already exists.";
  }
  return undefined;
}
