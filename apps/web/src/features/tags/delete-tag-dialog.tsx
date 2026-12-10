"use client";

import { toast } from "sonner";
import type { Tag } from "@knowledge-capture/shared";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { useDeleteTag } from "@/features/tags/use-tags";

interface DeleteTagDialogProps {
  tag: Tag;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeleteTagDialog({ tag, open, onOpenChange }: DeleteTagDialogProps) {
  const deleteTag = useDeleteTag();

  function handleOpenChange(next: boolean) {
    if (!next) deleteTag.reset();
    onOpenChange(next);
  }

  function confirm() {
    deleteTag.mutate(tag.id, {
      onSuccess: () => {
        toast.success(`Deleted tag "${tag.name}"`);
        onOpenChange(false);
      },
    });
  }

  return (
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Delete this tag?"
      description={
        <>
          <span className="font-medium text-foreground">{tag.name}</span> will be removed from every capture
          that uses it. The captures themselves are not deleted.
        </>
      }
      confirmLabel="Delete tag"
      isPending={deleteTag.isPending}
      error={deleteTag.error}
      onConfirm={confirm}
    />
  );
}
