"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { Tag } from "@knowledge-capture/shared";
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
import { validateTagName } from "@/features/tags/tag-validation";
import { useCreateTag, useRenameTag, useTags } from "@/features/tags/use-tags";

interface TagFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Renaming when given, creating otherwise. */
  tag?: Tag;
  onSaved?: (tag: Tag) => void;
}

// One dialog for create and rename: same field and rules, different mutation.
export function TagFormDialog({ open, onOpenChange, tag, onSaved }: TagFormDialogProps) {
  const [name, setName] = useState(tag?.name ?? "");
  const [error, setError] = useState<string>();
  const { data: tags = [] } = useTags();
  const create = useCreateTag();
  const rename = useRenameTag();
  const mutation = tag ? rename : create;

  function handleOpenChange(next: boolean) {
    if (!next) {
      setName(tag?.name ?? "");
      setError(undefined);
      mutation.reset();
    }
    onOpenChange(next);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const problem = validateTagName(name, tags, tag?.id);
    setError(problem);
    if (problem) return;

    const trimmed = name.trim();
    if (tag && trimmed === tag.name) {
      handleOpenChange(false);
      return;
    }
    const onSuccess = (saved: Tag) => {
      toast.success(tag ? `Renamed to "${saved.name}"` : `Created tag "${saved.name}"`);
      handleOpenChange(false);
      onSaved?.(saved);
    };
    if (tag) rename.mutate({ id: tag.id, name: trimmed }, { onSuccess });
    else create.mutate(trimmed, { onSuccess });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <form onSubmit={handleSubmit} noValidate>
          <DialogHeader className="gap-1 border-b border-border px-5 py-4">
            <DialogTitle className="text-base font-semibold">{tag ? "Rename tag" : "New tag"}</DialogTitle>
            <DialogDescription>
              {tag
                ? "The new name applies to every capture that uses this tag."
                : "Tags label captures so you can find them later. Names are not case-sensitive."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-5 px-5 py-5">
            <div className="grid gap-2">
              <Label htmlFor="tag-name">Name</Label>
              <Input
                id="tag-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setError(undefined);
                }}
                placeholder="e.g. reading"
                className="h-9"
                autoComplete="off"
                autoFocus
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "tag-name-error" : undefined}
              />
              {error && (
                <p id="tag-name-error" role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              )}
            </div>
            {mutation.error && (
              <p
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {mutation.error.message}
              </p>
            )}
          </div>

          <DialogFooter className="m-0 flex-row justify-end gap-2 rounded-b-md border-t border-border bg-muted px-5 py-3.5">
            <Button type="button" variant="outline" className="h-9 px-4" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="h-9 px-4" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving..." : tag ? "Save name" : "Create tag"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
