"use client";

import { useState, type FormEvent } from "react";
import type { Capture, CaptureContentFormat, CaptureType, Workspace } from "@knowledge-capture/shared";
import { hasMarkdownStructure, structureContent } from "@knowledge-capture/shared";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { CAPTURE_TYPE_LABELS, CONTENT_FORMAT_LABELS } from "@/features/captures/capture-labels";
import { TagField } from "@/features/captures/tag-field";
import {
  MAX_TITLE_LENGTH,
  validateCaptureForm,
  type CaptureFormErrors,
  type CaptureFormValues,
} from "@/features/captures/capture-validation";

export interface CaptureFormSubmit {
  values: CaptureFormValues;
  contentFormat: CaptureContentFormat;
  /** The complete selected tag set. */
  tagIds: string[];
}

interface CaptureFormProps {
  /** Present when editing; the form starts from these values. */
  capture?: Capture;
  workspaces: Workspace[];
  defaultWorkspaceId: string;
  /** Tags selected when the form opens (the capture's current tags when editing). */
  initialTagIds?: string[];
  tagsDisabled?: boolean;
  /** Rendered inside the <form> so the footer's submit button belongs to it. */
  children: React.ReactNode;
  onSubmit: (submit: CaptureFormSubmit) => void;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

// Used for both creating and editing. The title is styled as a document heading and the
// content as an open writing area, so the dialog reads like a note rather than a form.
export function CaptureForm({
  capture,
  workspaces,
  defaultWorkspaceId,
  initialTagIds = [],
  tagsDisabled,
  children,
  onSubmit,
}: CaptureFormProps) {
  const [values, setValues] = useState<CaptureFormValues>({
    workspaceId: capture?.workspace_id ?? defaultWorkspaceId,
    captureType: capture?.capture_type ?? "page",
    title: capture?.title ?? "",
    content: capture?.content ?? "",
    sourceUrl: capture?.source_url ?? "",
  });
  const [contentFormat, setContentFormat] = useState<CaptureContentFormat>(capture?.content_format ?? "text");
  const [tagIds, setTagIds] = useState<string[]>(initialTagIds);
  const [errors, setErrors] = useState<CaptureFormErrors>({});
  // Workspaces may finish loading after the form mounts; fall back to the default until chosen.
  const workspaceId = values.workspaceId || defaultWorkspaceId;
  const isNote = values.captureType === "note";

  function set<K extends keyof CaptureFormValues>(key: K, value: CaptureFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    // Drop a field's error as soon as the user edits it.
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const submitted = { ...values, workspaceId };
    const structured = structureContent(submitted.content, {
      html: contentFormat === "html" ? submitted.content : undefined,
      baseUrl: submitted.sourceUrl,
    });
    const formattedValues = { ...submitted, content: structured };
    const found = validateCaptureForm(formattedValues);
    setErrors(found);
    if (Object.keys(found).length === 0) {
      const format = contentFormat === "html" && structured === submitted.content
        ? "html"
        : contentFormat === "markdown" || hasMarkdownStructure(structured)
          ? "markdown"
          : "text";
      onSubmit({ values: formattedValues, contentFormat: format, tagIds });
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto px-5 py-5">
        {capture ? (
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {CAPTURE_TYPE_LABELS[capture.capture_type]}
          </p>
        ) : (
          <Tabs value={values.captureType} onValueChange={(v) => set("captureType", v as CaptureType)}>
            <TabsList aria-label="Capture type">
              <TabsTrigger value="page">Web capture</TabsTrigger>
              <TabsTrigger value="note">Note</TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        <div className="grid gap-1.5">
          <Label htmlFor="capture-title" className="sr-only">
            Title
          </Label>
          <Input
            id="capture-title"
            value={values.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder={isNote ? "Note title" : "Title"}
            maxLength={MAX_TITLE_LENGTH + 50}
            autoComplete="off"
            autoFocus
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={errors.title ? "capture-title-error" : undefined}
            className="h-11 border-transparent bg-transparent px-2.5 text-lg font-semibold shadow-none focus-visible:ring-0 md:text-xl"
          />
          <FieldError id="capture-title-error" message={errors.title} />
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="capture-content" className="sr-only">
            Content
          </Label>
          <Textarea
            id="capture-content"
            value={values.content}
            onChange={(e) => set("content", e.target.value)}
            placeholder={isNote ? "Write your note..." : "Paste or write the content you want to keep..."}
            className="min-h-56 leading-7"
            aria-invalid={errors.content ? true : undefined}
            aria-describedby={errors.content ? "capture-content-error" : undefined}
          />
          <FieldError id="capture-content-error" message={errors.content} />
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="capture-source">
            Source URL{" "}
            <span className="font-normal text-muted-foreground">{isNote ? "(optional)" : "(required)"}</span>
          </Label>
          <Input
            id="capture-source"
            type="url"
            inputMode="url"
            value={values.sourceUrl}
            onChange={(e) => set("sourceUrl", e.target.value)}
            placeholder="https://example.com/article"
            aria-invalid={errors.sourceUrl ? true : undefined}
            aria-describedby={errors.sourceUrl ? "capture-source-error" : undefined}
          />
          <FieldError id="capture-source-error" message={errors.sourceUrl} />
        </div>

        <TagField value={tagIds} onChange={setTagIds} disabled={tagsDisabled} />

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="capture-workspace">Workspace</Label>
            <Select value={workspaceId} onValueChange={(v) => set("workspaceId", v)}>
              <SelectTrigger
                id="capture-workspace"
                className="w-full"
                aria-invalid={errors.workspaceId ? true : undefined}
                aria-describedby={errors.workspaceId ? "capture-workspace-error" : undefined}
              >
                <SelectValue placeholder="Choose a workspace" />
              </SelectTrigger>
              <SelectContent>
                {workspaces.map((workspace) => (
                  <SelectItem key={workspace.id} value={workspace.id}>
                    {workspace.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError id="capture-workspace-error" message={errors.workspaceId} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="capture-format">Content format</Label>
            <Select value={contentFormat} onValueChange={(v) => setContentFormat(v as CaptureContentFormat)}>
              <SelectTrigger id="capture-format" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(CONTENT_FORMAT_LABELS) as CaptureContentFormat[]).map((format) => (
                  <SelectItem key={format} value={format}>
                    {CONTENT_FORMAT_LABELS[format]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
      {children}
    </form>
  );
}
