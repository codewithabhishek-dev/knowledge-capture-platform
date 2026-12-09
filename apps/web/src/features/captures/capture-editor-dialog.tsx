"use client";

import { useState } from "react";
import type { Capture } from "@knowledge-capture/shared";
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
import { CaptureForm, type CaptureFormSubmit } from "@/features/captures/capture-form";
import { buildCaptureChanges } from "@/features/captures/capture-changes";
import {
  useCaptureTags,
  useCreateCapture,
  useReplaceCaptureTags,
  useUpdateCapture,
  type CaptureInput,
} from "@/features/captures/use-captures";
import { useTags } from "@/features/tags/use-tags";
import { useWorkspaces } from "@/features/workspaces/use-workspaces";

interface CaptureEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Editing when given, creating otherwise. */
  capture?: Capture;
  /** Workspace preselected for a new capture (the active filter, if any). */
  defaultWorkspaceId?: string | null;
  onSaved?: (capture: Capture) => void;
}

function sameSet(a: string[], b: string[]) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

// One dialog for create and edit: same form, different mutations. Tags are saved with a
// separate PUT after the capture itself, since the capture API does not take tags.
export function CaptureEditorDialog({
  open,
  onOpenChange,
  capture,
  defaultWorkspaceId,
  onSaved,
}: CaptureEditorDialogProps) {
  const { data: workspaces = [] } = useWorkspaces();
  const { data: allTags = [] } = useTags();
  const create = useCreateCapture();
  const update = useUpdateCapture(capture?.id ?? "");
  const replaceTags = useReplaceCaptureTags();
  // The capture's current tags must be known before editing: the form submits the complete set,
  // so saving without them would wipe the tags.
  const assigned = useCaptureTags(capture?.id ?? null);
  // Partial-failure state: the capture exists on the server but its tags were not saved.
  const [created, setCreated] = useState<Capture | null>(null);
  // Edit: the capture as last saved, so a retry compares against it rather than the stale prop.
  const [saved, setSaved] = useState<Capture | null>(null);
  const [saving, setSaving] = useState(false);
  const initialWorkspaceId =
    defaultWorkspaceId ?? workspaces.find((w) => w.is_default)?.id ?? workspaces[0]?.id ?? "";
  const mutationError = (capture ? update.error : create.error) ?? replaceTags.error;

  function resetSaveState() {
    create.reset();
    update.reset();
    replaceTags.reset();
    setCreated(null);
    setSaved(null);
  }

  function finish(result: Capture, message: string) {
    // The dialog stays mounted, so clear the partial-save state or the next "New capture"
    // would reuse this one.
    resetSaveState();
    toast.success(message);
    onOpenChange(false);
    onSaved?.(result);
  }

  async function handleSubmit({ values, contentFormat, tagIds: selected }: CaptureFormSubmit) {
    const input = {
      workspace_id: values.workspaceId,
      capture_type: values.captureType,
      content_format: contentFormat,
      title: values.title.trim(),
      content: values.content,
      source_url: values.sourceUrl.trim() || null,
    };
    // Ignore ids of tags that no longer exist (deleted in another tab); the API would reject them.
    const knownIds = new Set(allTags.map((t) => t.id));
    const tagIds = selected.filter((id) => knownIds.has(id));
    setSaving(true);
    try {
      if (capture) await saveEdit(capture, input, tagIds);
      else await saveNew(input, tagIds);
    } catch {
      // Each mutation keeps its own error, shown under the form.
    } finally {
      setSaving(false);
    }
  }

  async function saveNew(input: CaptureInput, tagIds: string[]) {
    // A retry after a tag failure reuses the capture instead of creating a duplicate.
    const target = created ?? (await create.mutateAsync(input));
    setCreated(target);
    if (tagIds.length > 0) {
      replaceTags.reset();
      try {
        await replaceTags.mutateAsync({ captureId: target.id, tagIds });
      } catch (error) {
        toast.error("Capture saved, but its tags could not be saved");
        throw error;
      }
    }
    finish(target, "Capture saved");
  }

  async function saveEdit(original: Capture, input: CaptureInput, tagIds: string[]) {
    let current = saved ?? original;
    // Send only what changed so untouched metadata (source title, captured time) is preserved.
    const changes = buildCaptureChanges(current, input);
    if (Object.keys(changes).length > 0) {
      current = await update.mutateAsync(changes);
      setSaved(current);
    }
    const before = assigned.data?.map((t) => t.id) ?? [];
    if (!sameSet(before, tagIds)) {
      replaceTags.reset();
      try {
        await replaceTags.mutateAsync({ captureId: original.id, tagIds });
      } catch (error) {
        toast.error("Changes saved, but the tags could not be updated");
        throw error;
      }
    }
    finish(current, "Changes saved");
  }

  const tagsFailedAfterSave = Boolean(replaceTags.error);

  function handleOpenChange(next: boolean) {
    if (!next) {
      // Closing after a partial failure: the capture exists, so still open it.
      if (created && tagsFailedAfterSave) onSaved?.(created);
      resetSaveState();
    }
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[min(90svh,48rem)] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="gap-0.5 border-b border-border px-5 py-3.5">
          <DialogTitle className="text-base font-semibold">{capture ? "Edit capture" : "New capture"}</DialogTitle>
          <DialogDescription>
            {capture ? "Changes are saved to this capture only." : "Save a web page excerpt or write a note."}
          </DialogDescription>
        </DialogHeader>
        {capture && assigned.isLoading ? (
          <p className="px-5 py-8 text-sm text-muted-foreground">Loading capture...</p>
        ) : capture && assigned.error ? (
          <div role="alert" className="grid gap-3 px-5 py-8 text-sm">
            <p className="text-destructive">{assigned.error.message}</p>
            <div>
              <Button type="button" variant="outline" size="sm" onClick={() => void assigned.refetch()}>
                Try again
              </Button>
            </div>
          </div>
        ) : (
          // Re-mounted per capture so the form always starts from the capture being edited.
          <CaptureForm
            key={capture?.id ?? "new"}
            capture={capture}
            workspaces={workspaces}
            defaultWorkspaceId={initialWorkspaceId}
            initialTagIds={assigned.data?.map((t) => t.id)}
            tagsDisabled={saving}
            onSubmit={(submit) => void handleSubmit(submit)}
          >
            {mutationError && (
              <p
                role="alert"
                className="mx-5 mb-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {tagsFailedAfterSave
                  ? `${capture ? "Your changes were saved" : "The capture was created"}, but its tags could not be saved: ${mutationError.message}`
                  : mutationError.message}
              </p>
            )}
            <DialogFooter className="m-0 flex-row justify-end gap-2 rounded-b-md border-t border-border bg-muted px-5 py-3.5">
              <Button type="button" variant="outline" className="h-9 px-4" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" className="h-9 px-4" disabled={saving}>
                {saving
                  ? "Saving..."
                  : tagsFailedAfterSave
                    ? "Retry saving tags"
                    : capture
                      ? "Save changes"
                      : "Save capture"}
              </Button>
            </DialogFooter>
          </CaptureForm>
        )}
      </DialogContent>
    </Dialog>
  );
}
