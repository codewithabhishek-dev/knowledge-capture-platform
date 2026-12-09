import { X } from "lucide-react";
import type { Tag } from "@knowledge-capture/shared";
import { useTagColorIndex } from "@/features/tags/use-tag-color";
import { cn } from "@/lib/utils";

interface TagLabelProps {
  tag: Pick<Tag, "id" | "name">;
  className?: string;
  /** Adds a remove button inside the label (used where the tag set is editable). */
  onRemove?: () => void;
  removeDisabled?: boolean;
}

// A small paper label with a punched hole. Colours come from CSS (see globals.css), so the
// component hardcodes no theme colours.
export function TagLabel({ tag, className, onRemove, removeDisabled }: TagLabelProps) {
  const colorIndex = useTagColorIndex(tag.id);
  return (
    <span data-tag-color={colorIndex} className={cn("tag-label", className)} title={tag.name}>
      <span className="tag-label-face">
        <span className="tag-label-hole" aria-hidden="true" />
        <span className="min-w-0 truncate">{tag.name}</span>
        {onRemove && (
          <button
            type="button"
            aria-label={`Remove tag ${tag.name}`}
            disabled={removeDisabled}
            onClick={onRemove}
            className="-mr-1 flex-none rounded-md p-0.5 opacity-70 outline-none transition-opacity hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        )}
      </span>
    </span>
  );
}
