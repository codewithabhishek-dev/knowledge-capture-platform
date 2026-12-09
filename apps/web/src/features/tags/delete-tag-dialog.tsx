"use client";

import { toast } from "sonner";
import type { Tag } from "@knowledge-capture/shared";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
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
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this tag?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium text-foreground">{tag.name}</span> will be removed from every capture
            that uses it. The captures themselves are not deleted.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {deleteTag.error && (
          <p role="alert" className="text-sm text-destructive">
            {deleteTag.error.message}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteTag.isPending}>Cancel</AlertDialogCancel>
          {/* A plain Button, not AlertDialogAction, so the dialog stays open if the request fails. */}
          <Button variant="destructive" onClick={confirm} disabled={deleteTag.isPending}>
            {deleteTag.isPending ? "Deleting..." : "Delete tag"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
