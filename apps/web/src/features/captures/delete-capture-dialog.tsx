"use client";

import type { Capture } from "@knowledge-capture/shared";
import { toast } from "sonner";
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
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this capture?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium text-foreground">{capture.title}</span> will be removed from your
            captures and search results.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {deleteCapture.error && (
          <p role="alert" className="text-sm text-destructive">
            {deleteCapture.error.message}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteCapture.isPending}>Cancel</AlertDialogCancel>
          {/* A plain Button, not AlertDialogAction, so the dialog stays open if the request fails. */}
          <Button variant="destructive" onClick={confirm} disabled={deleteCapture.isPending}>
            {deleteCapture.isPending ? "Deleting..." : "Delete"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
