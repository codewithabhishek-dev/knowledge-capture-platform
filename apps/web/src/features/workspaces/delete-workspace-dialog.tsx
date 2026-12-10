"use client";

import { toast } from "sonner";
import type { Workspace } from "@knowledge-capture/shared";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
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
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Delete this workspace?"
      description={
        <>
          <span className="font-medium text-foreground">{workspace.name}</span> will be deleted. Only empty
          workspaces can be deleted: move or delete its captures first.
          {workspace.is_default && " Another workspace becomes your default."}
        </>
      }
      confirmLabel="Delete workspace"
      isPending={deleteWorkspace.isPending}
      error={deleteWorkspace.error}
      onConfirm={confirm}
    />
  );
}
