import type { KeyboardEvent } from "react";

/**
 * Arrow/Home/End key handling shared by every `role="tablist"` in the web app.
 * Returns the index to select, or null when the key is not a navigation key.
 */
export function nextTabIndex(key: string, current: number, count: number): number | null {
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return (current + 1) % count;
    case "ArrowLeft":
    case "ArrowUp":
      return (current - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/** Selects the next tab and moves focus to it so keyboard users stay in the tab list. */
export function handleTabListKeyDown(
  event: KeyboardEvent<HTMLElement>,
  current: number,
  count: number,
  select: (index: number) => void,
) {
  const target = nextTabIndex(event.key, current, count);
  if (target === null) return;
  event.preventDefault();
  select(target);
  event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[target]?.focus();
}
