"use client";

import { Plus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TagPicker } from "@/features/captures/tag-picker";
import { useTags } from "@/features/tags/use-tags";

interface TagFieldProps {
  value: string[];
  onChange: (tagIds: string[]) => void;
  disabled?: boolean;
}

// Tag selection inside the capture form: removable chips plus a searchable picker.
// Existing tags only; creating tags happens on the Tags page.
export function TagField({ value, onChange, disabled }: TagFieldProps) {
  const { data: tags = [], isLoading, error, refetch } = useTags();
  // An id with no matching tag (deleted elsewhere) shows no chip; the dialog drops it on save.
  const selected = tags.filter((tag) => value.includes(tag.id));

  return (
    <div className="grid gap-1.5">
      {/* Not bound to a control: the group has several buttons, each named by its own text. */}
      <Label asChild>
        <span>Tags</span>
      </Label>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading tags...</p>
      ) : error ? (
        <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <span>{error.message}</span>
          <Button type="button" variant="outline" size="xs" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          {selected.map((tag) => (
            <Badge key={tag.id} variant="outline" className="gap-1 rounded-md pr-0.5">
              {tag.name}
              <button
                type="button"
                aria-label={`Remove tag ${tag.name}`}
                disabled={disabled}
                onClick={() => onChange(value.filter((id) => id !== tag.id))}
                className="rounded-md p-0.5 text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </Badge>
          ))}
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" size="xs" disabled={disabled}>
                <Plus aria-hidden="true" />
                {selected.length ? "Add more" : "Add tags"}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 p-0">
              <TagPicker tags={tags} selectedIds={value} onChange={onChange} disabled={disabled} />
            </PopoverContent>
          </Popover>
        </div>
      )}
    </div>
  );
}
