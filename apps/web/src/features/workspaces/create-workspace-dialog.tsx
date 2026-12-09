"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCreateWorkspace } from "@/features/workspaces/use-workspaces";
import { validateWorkspaceForm, type WorkspaceFormErrors } from "@/features/workspaces/validation";

interface CreateWorkspaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateWorkspaceDialog({ open, onOpenChange }: CreateWorkspaceDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<WorkspaceFormErrors>({});
  const createWorkspace = useCreateWorkspace();

  function handleOpenChange(next: boolean) {
    if (!next) {
      setName("");
      setDescription("");
      setErrors({});
      createWorkspace.reset();
    }
    onOpenChange(next);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validateWorkspaceForm(name, description);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    createWorkspace.mutate(
      { name: name.trim(), description: description.trim() || undefined },
      {
        onSuccess: (workspace) => {
          toast.success(`Created workspace "${workspace.name}"`);
          handleOpenChange(false);
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <form onSubmit={handleSubmit} noValidate>
          <DialogHeader className="gap-1 border-b border-border px-5 py-4">
            <DialogTitle className="text-base font-semibold">New workspace</DialogTitle>
            <DialogDescription>
              Workspaces keep related captures together. You can create as many as you need.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-5 px-5 py-5">
            <div className="grid gap-2">
              <Label htmlFor="workspace-name">Name</Label>
              <Input
                id="workspace-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Research notes"
                className="h-9"
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={errors.name ? "workspace-name-error" : undefined}
                autoComplete="off"
                autoFocus
              />
              {errors.name && (
                <p id="workspace-name-error" role="alert" className="text-xs text-destructive">
                  {errors.name}
                </p>
              )}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="workspace-description">
                Description <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="workspace-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What do you plan to save here?"
                aria-invalid={errors.description ? true : undefined}
                aria-describedby={errors.description ? "workspace-description-error" : undefined}
                rows={3}
                className="min-h-20 resize-none"
              />
              {errors.description && (
                <p id="workspace-description-error" role="alert" className="text-xs text-destructive">
                  {errors.description}
                </p>
              )}
            </div>
            {createWorkspace.error && (
              <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {createWorkspace.error.message}
              </p>
            )}
          </div>

          <DialogFooter className="m-0 flex-row justify-end gap-2 rounded-b-md border-t border-border bg-muted px-5 py-3.5">
            <Button type="button" variant="outline" className="h-9 px-4" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="h-9 px-4" disabled={createWorkspace.isPending}>
              {createWorkspace.isPending ? "Creating..." : "Create workspace"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
