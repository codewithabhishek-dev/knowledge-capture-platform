"use client";

import { Tag as TagIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TagPicker } from "@/features/captures/tag-picker";
import { useCaptureTags, useReplaceCaptureTags } from "@/features/captures/use-captures";
import { HangingTags } from "@/features/tags/hanging-tags";
import { useTags } from "@/features/tags/use-tags";

// The tags of one capture, with a picker to change them. The tag set is replaced as a whole
// (PUT), so each toggle sends the full new selection.
export function CaptureTags({ captureId }: { captureId: string }) {
  const { data: assigned, isLoading, error } = useCaptureTags(captureId);
  const { data: allTags = [] } = useTags();
  const replace = useReplaceCaptureTags();

  const assignedIds = assigned?.map((t) => t.id) ?? [];

  function change(tagIds: string[]) {
    replace.mutate({ captureId, tagIds }, { onError: (e) => toast.error(e.message) });
  }

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading tags...</p>;
  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error.message}
      </p>
    );
  }

  const editButton = (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="xs" className="text-muted-foreground">
          <TagIcon aria-hidden="true" />
          {assigned?.length ? "Edit tags" : "Add tags"}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-0">
        <TagPicker tags={allTags} selectedIds={assignedIds} onChange={change} disabled={replace.isPending} />
      </PopoverContent>
    </Popover>
  );

  // Untagged captures show just the button; tagged ones hang their labels from a punched hole.
  if (!assigned?.length) return <div>{editButton}</div>;
  return (
    <HangingTags
      tags={assigned}
      attach="hole"
      removeDisabled={replace.isPending}
      // PUT replaces the whole set, so send every tag except this one.
      onRemove={(tag) => change(assignedIds.filter((id) => id !== tag.id))}
    >
      {editButton}
    </HangingTags>
  );
}
