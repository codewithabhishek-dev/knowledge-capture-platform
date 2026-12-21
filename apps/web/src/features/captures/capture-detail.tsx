"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ExternalLink, Heart, Pencil, Trash2 } from "lucide-react";
import type { Capture } from "@knowledge-capture/shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CaptureEditorDialog } from "@/features/captures/capture-editor-dialog";
import { CaptureTags } from "@/features/captures/capture-tags";
import { CAPTURE_TYPE_LABELS, CONTENT_FORMAT_LABELS } from "@/features/captures/capture-labels";
import { isHttpUrl } from "@/features/captures/capture-validation";
import { DeleteCaptureDialog } from "@/features/captures/delete-capture-dialog";
import { SourceFavicon } from "@/features/captures/source-favicon";
import { useCapture, useSetCaptureFavorite } from "@/features/captures/use-captures";
import { useWorkspaces } from "@/features/workspaces/use-workspaces";
import { ApiError } from "@/lib/api-request";
import { formatDateTime } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import { MarkdownContent } from "@/features/captures/markdown-content";

interface CaptureDetailProps {
  captureId: string;
  /** Row from the list, shown immediately while the full capture is verified. */
  placeholder?: Capture;
  /** Where "Back" goes on small screens, where the detail replaces the list. */
  backHref: string;
  onDeleted: () => void;
  /** Called when the favorite is removed; the Favorites page uses it to close the detail. */
  onUnfavorited?: () => void;
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 text-sm">
      <dt className="w-20 shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

export function CaptureDetail({ captureId, placeholder, backHref, onDeleted, onUnfavorited }: CaptureDetailProps) {
  // After a delete the cache entry is removed; stop observing it so it is not refetched (404).
  const [deleted, setDeleted] = useState(false);
  const query = useCapture(captureId, !deleted);
  const { data: workspaces } = useWorkspaces();
  const setFavorite = useSetCaptureFavorite();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const capture = query.data ?? placeholder;
  if (deleted) return null;

  const backLink = (
    <Button asChild variant="ghost" size="sm" className="-ml-2 lg:hidden">
      <Link href={backHref} scroll={false}>
        <ArrowLeft aria-hidden="true" />
        All captures
      </Link>
    </Button>
  );

  if (!capture) {
    if (query.error) {
      return (
        <div role="alert" className="space-y-3 text-sm">
          {backLink}
          <p className="text-destructive">
            {query.error instanceof ApiError && query.error.status === 404
              ? "This capture no longer exists."
              : query.error.message}
          </p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      );
    }
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading capture">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  const workspaceName = workspaces?.find((w) => w.id === capture.workspace_id)?.name;

  return (
    <article className="space-y-6" aria-labelledby="capture-heading">
      {backLink}
      <header className="space-y-3">
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
          <h2 id="capture-heading" className="min-w-0 text-xl font-semibold tracking-tight break-words sm:flex-1">
            {capture.title}
          </h2>
          <div className="flex w-full shrink-0 items-center gap-1 sm:w-auto">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={capture.is_favorite ? "Remove from favorites" : "Add to favorites"}
              aria-pressed={capture.is_favorite}
              onClick={() => {
                const isFavorite = !capture.is_favorite;
                setFavorite.mutate({ capture, isFavorite });
                // On the Favorites page the capture leaves the list, so its detail goes too.
                if (!isFavorite) onUnfavorited?.();
              }}
            >
              <Heart
                aria-hidden="true"
                className={cn("transition-colors duration-150", capture.is_favorite && "fill-red-500 text-red-500")}
              />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil aria-hidden="true" />
              Edit
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDeleting(true)}>
              <Trash2 aria-hidden="true" />
              Delete
            </Button>
          </div>
        </div>
        <CaptureTags captureId={capture.id} />
      </header>

      <dl className="space-y-1.5 border-y border-border py-4">
        <Meta label="Type">{CAPTURE_TYPE_LABELS[capture.capture_type]}</Meta>
        <Meta label="Workspace">{workspaceName ?? "Unknown"}</Meta>
        <Meta label="Source">
          <div className="flex min-w-0 items-center">
          {capture.source_url && isHttpUrl(capture.source_url) ? (
            <a
              href={capture.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md text-foreground underline underline-offset-4 decoration-border hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <SourceFavicon capture={capture} className="mr-1 shrink-0" />
              <span className="truncate">{capture.source_title || capture.source_domain || capture.source_url}</span>
              <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <SourceFavicon capture={capture} className="shrink-0" />
              None
            </span>
          )}
          {capture.source_title && capture.source_domain && (
            <span className="ml-2 truncate text-muted-foreground">{capture.source_domain}</span>
          )}
          </div>
        </Meta>
        <Meta label="Created">
          <time dateTime={capture.created_at}>{formatDateTime(capture.created_at)}</time>
        </Meta>
        <Meta label="Updated">
          <time dateTime={capture.updated_at}>{formatDateTime(capture.updated_at)}</time>
        </Meta>
      </dl>

      <section aria-label="Content" className="space-y-2">
        {capture.content_format === "markdown" ? (
          <MarkdownContent content={capture.content} />
        ) : (
          <>
            {capture.content_format === "html" && (
              <p className="text-xs text-muted-foreground">
                {CONTENT_FORMAT_LABELS[capture.content_format]} source, shown as plain text.
              </p>
            )}
            <div className="max-w-[68ch] text-[15px] leading-7 break-words whitespace-pre-wrap">
              {capture.content}
            </div>
          </>
        )}
      </section>

      <CaptureEditorDialog open={editing} onOpenChange={setEditing} capture={capture} />
      <DeleteCaptureDialog capture={capture} open={deleting} onOpenChange={setDeleting} onDeleted={() => {
          setDeleted(true);
          onDeleted();
        }}
      />
    </article>
  );
}
