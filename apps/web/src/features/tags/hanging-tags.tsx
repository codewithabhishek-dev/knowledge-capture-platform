import type { ReactNode } from "react";
import type { Tag } from "@knowledge-capture/shared";
import { TagLabel } from "@/features/tags/tag-label";
import { cn } from "@/lib/utils";

interface HangingTagsProps {
  tags: Tag[];
  /**
   * "string": only the thread entering the first label, for a parent that draws the hole and the
   * rest of the string itself (capture cards). "hole": draws its own hole and string (detail view).
   */
  attach: "string" | "hole";
  onRemove?: (tag: Tag) => void;
  removeDisabled?: boolean;
  /** Extra controls after the labels, e.g. the "Edit tags" button. */
  children?: ReactNode;
  className?: string;
}

// One thread leads into the first label's hole; every label sits in a wrapping row below it,
// so any number of tags stays tidy and nothing overlaps. Purely presentational (aria-hidden parts).
// Geometry: the first label's hole centre is 8.5px from the container's left edge, where the thread runs.
export function HangingTags({ tags, attach, onRemove, removeDisabled, children, className }: HangingTagsProps) {
  const withHole = attach === "hole";
  return (
    <div className={cn("relative flex flex-wrap items-start gap-1.5", withHole ? "pt-[22px]" : "pt-3", className)}>
      {withHole && (
        <span
          aria-hidden="true"
          className="absolute top-0 left-[4.5px] size-2 rounded-full bg-background shadow-[inset_0_0_0_1px_var(--border),inset_0_1px_2px_rgba(0,0,0,0.25)]"
        />
      )}
      {tags.length > 0 && (
        <span
          aria-hidden="true"
          className={cn("absolute left-2 w-px bg-muted-foreground/45", withHole ? "top-2 h-[21.5px]" : "top-0 h-[19.5px]")}
        />
      )}
      {tags.map((tag) => (
        <TagLabel
          key={tag.id}
          tag={tag}
          onRemove={onRemove ? () => onRemove(tag) : undefined}
          removeDisabled={removeDisabled}
        />
      ))}
      {children}
    </div>
  );
}
