"use client";

import { toast } from "sonner";
import type { Workspace } from "@knowledge-capture/shared";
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
import { useDeleteWorkspace } from "@/features/workspaces/use-workspaces";

interface DeleteWorkspaceDialogProps {
  workspace: Workspace;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: (workspace: Workspace) => void;
}

export function DeleteWorkspaceDialog({ workspace, open, onOpenChange, onDeleted }: DeleteWorkspaceDialogProps) {
  const deleteWorkspace = useDeleteWorkspace();

  function handleOpenChange(next: boolean) {
    if (!next) deleteWorkspace.reset();
    onOpenChange(next);
  }

  function confirm() {
    deleteWorkspace.mutate(workspace.id, {
      onSuccess: () => {
        toast.success(`Deleted workspace "${workspace.name}"`);
        onOpenChange(false);
        onDeleted?.(workspace);
      },
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this workspace?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium text-foreground">{workspace.name}</span> will be deleted. Only empty
            workspaces can be deleted: move or delete its captures first.
            {workspace.is_default && " Another workspace becomes your default."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {deleteWorkspace.error && (
          <p role="alert" className="text-sm text-destructive">
            {deleteWorkspace.error.message}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteWorkspace.isPending}>Cancel</AlertDialogCancel>
          {/* A plain Button, not AlertDialogAction, so the dialog stays open if the request fails. */}
          <Button variant="destructive" onClick={confirm} disabled={deleteWorkspace.isPending}>
            {deleteWorkspace.isPending ? "Deleting..." : "Delete workspace"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
