"use client";

import type { Capture } from "@knowledge-capture/shared";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { useDeleteCapture } from "@/features/captures/use-captures";

interface DeleteCaptureDialogProps {
  capture: Capture;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}

export function DeleteCaptureDialog({ capture, open, onOpenChange, onDeleted }: DeleteCaptureDialogProps) {
  const deleteCapture = useDeleteCapture();

  function handleOpenChange(next: boolean) {
    if (!next) deleteCapture.reset();
    onOpenChange(next);
  }

  function confirm() {
    deleteCapture.mutate(capture.id, {
      onSuccess: () => {
        toast.success("Capture deleted");
        onOpenChange(false);
        onDeleted();
      },
    });
  }

  return (
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Delete this capture?"
      description={
        <>
          <span className="font-medium text-foreground">{capture.title}</span> will be removed from your
          captures and search results.
        </>
      }
      confirmLabel="Delete"
      isPending={deleteCapture.isPending}
      error={deleteCapture.error}
      onConfirm={confirm}
    />
  );
}
