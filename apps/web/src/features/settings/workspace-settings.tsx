"use client";

import { useState, type FormEvent } from "react";
import type { Workspace } from "@knowledge-capture/shared";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { SettingsGroup } from "@/features/settings/settings-layout";
import { useUpdateWorkspace, useWorkspaces } from "@/features/workspaces/use-workspaces";
import { validateWorkspaceForm, type WorkspaceFormErrors } from "@/features/workspaces/validation";

function WorkspaceRow({ workspace }: { workspace: Workspace }) {
  const [name, setName] = useState(workspace.name);
  const [description, setDescription] = useState(workspace.description ?? "");
  const [errors, setErrors] = useState<WorkspaceFormErrors>({});
  const update = useUpdateWorkspace();
  const unchanged = name.trim() === workspace.name && description.trim() === (workspace.description ?? "");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validateWorkspaceForm(name, description);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    update.mutate(
      { id: workspace.id, name: name.trim(), description: description.trim() || null },
      { onSuccess: () => toast.success(`Saved "${name.trim()}"`) },
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-3 rounded-md border border-border bg-glass-field p-4">
      <div className="grid gap-2">
        <Label htmlFor={`ws-name-${workspace.id}`}>
          Name
          {workspace.is_default && (
            <Badge variant="secondary" className="ml-2">
              Default
            </Badge>
          )}
        </Label>
        <Input id={`ws-name-${workspace.id}`} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.name)} />
        {errors.name && <p role="alert" className="text-sm text-destructive">{errors.name}</p>}
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`ws-desc-${workspace.id}`}>Description</Label>
        <Textarea id={`ws-desc-${workspace.id}`} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        {errors.description && <p role="alert" className="text-sm text-destructive">{errors.description}</p>}
      </div>
      {update.error && <p role="alert" className="text-sm text-destructive">{update.error.message}</p>}
      <Button type="submit" size="sm" className="w-fit" disabled={update.isPending || unchanged}>
        {update.isPending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}

export function WorkspaceSettings() {
  const { data, isLoading, error, refetch } = useWorkspaces();
  if (isLoading) return <Skeleton className="h-40 max-w-xl rounded-md" aria-busy="true" />;
  if (error) {
    return (
      <div role="alert" className="space-y-2 text-sm">
        <p className="text-destructive">{error.message}</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>Try again</Button>
      </div>
    );
  }
  if (!data?.length) {
    return (
      <div className="max-w-xl rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        You have no workspaces yet. Create one from the sidebar.
      </div>
    );
  }
  return (
    <SettingsGroup title="Your workspaces" description="Rename a workspace or edit its description.">
      <div className="grid max-w-xl gap-3">{data.map((w) => <WorkspaceRow key={w.id} workspace={w} />)}</div>
    </SettingsGroup>
  );
}
