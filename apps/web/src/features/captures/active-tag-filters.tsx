import { X } from "lucide-react";
import type { Tag } from "@knowledge-capture/shared";
import { Badge } from "@/components/ui/badge";

interface ActiveTagFiltersProps {
  tagIds: string[];
  tags: Tag[];
  onRemove: (tagId: string) => void;
}

// Shows the tag filters currently in the URL, each removable. A tag id that is not in the
// loaded list (deleted, or typed by hand) is still shown so it can be removed.
export function ActiveTagFilters({ tagIds, tags, onRemove }: ActiveTagFiltersProps) {
  if (tagIds.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Active tag filters">
      <span className="text-xs text-muted-foreground">Tagged</span>
      {tagIds.map((id) => {
        const name = tags.find((t) => t.id === id)?.name ?? "Unknown tag";
        return (
          <Badge key={id} variant="outline" className="gap-1 rounded-md pr-0.5">
            {name}
            <button
              type="button"
              aria-label={`Remove tag filter ${name}`}
              onClick={() => onRemove(id)}
              className="rounded-md p-0.5 text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          </Badge>
        );
      })}
    </div>
  );
}
