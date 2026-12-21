"use client";

import { ChevronLeft, ChevronRight, Heart, Library } from "lucide-react";
import type { Capture, Workspace } from "@knowledge-capture/shared";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CaptureListItem } from "@/features/captures/capture-list-item";
import { CAPTURE_PAGE_SIZE } from "@/features/captures/capture-query";

interface CaptureListProps {
  captures: Capture[] | undefined;
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  /** Replaces "Try again" when retrying cannot help (e.g. a filter points at a deleted tag). */
  errorAction?: { label: string; onClick: () => void };
  workspaces: Workspace[];
  selectedId: string | null;
  hrefFor: (captureId: string) => string;
  hasActiveFilters: boolean;
  /** The Favorites page: an empty list means nothing is starred, not that nothing was saved. */
  favoritesOnly?: boolean;
  onClearFilters: () => void;
  onCreate: () => void;
  page: number;
  onPageChange: (page: number) => void;
}

export function CaptureList({
  captures,
  isLoading,
  error,
  onRetry,
  errorAction,
  workspaces,
  selectedId,
  hrefFor,
  hasActiveFilters,
  favoritesOnly = false,
  onClearFilters,
  onCreate,
  page,
  onPageChange,
}: CaptureListProps) {
  if (isLoading) {
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Loading captures">
        {[0, 1, 2, 3, 4].map((key) => (
          <Skeleton key={key} className="h-[4.5rem]" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="space-y-2 text-sm">
        <p className="text-destructive">{error.message}</p>
        <Button variant="outline" size="sm" onClick={errorAction?.onClick ?? onRetry}>
          {errorAction?.label ?? "Try again"}
        </Button>
      </div>
    );
  }

  if (!captures || captures.length === 0) {
    // An empty page past the first one only happens after deleting the last row of a page.
    if (page > 0) {
      return (
        <EmptyState icon={Library} title="No more captures" description="You have reached the end of the list.">
          <Button variant="outline" size="sm" onClick={() => onPageChange(page - 1)}>
            Previous page
          </Button>
        </EmptyState>
      );
    }
    return hasActiveFilters ? (
      <EmptyState icon={Library} title="No matching captures" description="Nothing matches the current search and filters.">
        <Button variant="outline" size="sm" onClick={onClearFilters}>
          Clear filters
        </Button>
      </EmptyState>
    ) : favoritesOnly ? (
      <EmptyState
        icon={Heart}
        title="No favorites yet"
        description="Open a capture and click the heart to keep it here."
      />
    ) : (
      <EmptyState icon={Library} title="No captures yet" description="Save a web excerpt or write a note to get started.">
        <Button size="sm" onClick={onCreate}>
          New capture
        </Button>
      </EmptyState>
    );
  }

  const workspaceNames = new Map(workspaces.map((w) => [w.id, w.name]));
  // The API returns no total, so a full page is the only hint that more may follow.
  const hasNext = captures.length === CAPTURE_PAGE_SIZE;

  return (
    <div className="space-y-3">
      <ul className="space-y-0.5" aria-label="Captures">
        {captures.map((capture) => (
          <CaptureListItem
            key={capture.id}
            capture={capture}
            workspaceName={workspaceNames.get(capture.workspace_id)}
            selected={capture.id === selectedId}
            href={hrefFor(capture.id)}
          />
        ))}
      </ul>
      {(page > 0 || hasNext) && (
        <nav aria-label="Pagination" className="flex items-center justify-between text-sm text-muted-foreground">
          <Button variant="ghost" size="sm" disabled={page === 0} onClick={() => onPageChange(page - 1)}>
            <ChevronLeft aria-hidden="true" />
            Previous
          </Button>
          <span>Page {page + 1}</span>
          <Button variant="ghost" size="sm" disabled={!hasNext} onClick={() => onPageChange(page + 1)}>
            Next
            <ChevronRight aria-hidden="true" />
          </Button>
        </nav>
      )}
    </div>
  );
}
