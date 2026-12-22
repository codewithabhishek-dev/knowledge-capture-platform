"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { PageContainer } from "@/components/shared/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { ActiveTagFilters } from "@/features/captures/active-tag-filters";
import { CaptureDetail } from "@/features/captures/capture-detail";
import { CaptureEditorDialog } from "@/features/captures/capture-editor-dialog";
import { CaptureFiltersBar } from "@/features/captures/capture-filters";
import { CaptureList } from "@/features/captures/capture-list";
import {
  countActiveFilters,
  EMPTY_FILTERS,
  filtersToSearchParams,
  parseCaptureFilters,
  type CaptureFilters,
} from "@/features/captures/capture-query";
import { useCaptures } from "@/features/captures/use-captures";
import { useTags } from "@/features/tags/use-tags";
import { useWorkspaces } from "@/features/workspaces/use-workspaces";
import { ApiError } from "@/lib/api-request";
import { cn } from "@/lib/utils";

// The capture browser. Filters, the open capture and the page number live in the URL, so a
// view can be shared, reloaded and navigated with the back button.
export function CapturesView({ favoritesOnly = false }: { favoritesOnly?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filters = { ...parseCaptureFilters(searchParams), isFavorite: favoritesOnly };
  const selectedId = searchParams.get("capture");
  const [creating, setCreating] = useState(false);

  const { data: workspaces = [] } = useWorkspaces();
  const { data: tags = [] } = useTags();
  const list = useCaptures(filters);

  function urlFor(next: CaptureFilters, captureId: string | null): string {
    const params = filtersToSearchParams(next);
    if (captureId) params.set("capture", captureId);
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  }

  function changeFilters(changes: Partial<CaptureFilters>) {
    // Any filter change returns to page 1 and closes the open capture; paging keeps both.
    const keepsPosition = "page" in changes;
    const next = { ...filters, ...(keepsPosition ? {} : { page: 0 }), ...changes };
    router.replace(urlFor(next, keepsPosition ? selectedId : null), { scroll: false });
  }

  const hasActiveFilters = countActiveFilters(filters) > 0 || Boolean(filters.q.trim()) || Boolean(filters.workspaceId);
  const currentWorkspace = workspaces.find((w) => w.id === filters.workspaceId);
  const listHref = urlFor(filters, null);

  // A tag or workspace id in the URL that no longer exists makes the list answer 404.
  // Offer to drop that filter instead of a dead end.
  const missing =
    list.error instanceof ApiError && list.error.status === 404
      ? list.error.message === "Tag not found"
        ? { label: "Remove tag filters", clear: { tagIds: [] } }
        : list.error.message === "Workspace not found"
          ? { label: "Show all workspaces", clear: { workspaceId: null } }
          : null
      : null;

  return (
    // From lg up the page fills the screen and the list and the reading pane scroll on their own.
    <PageContainer className="max-w-7xl lg:flex lg:h-full lg:flex-col">
      <PageHeader
        title={favoritesOnly ? "Favorites" : (currentWorkspace?.name ?? "All captures")}
        description={favoritesOnly ? "Captures you marked with a heart." : (currentWorkspace?.description ?? undefined)}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" />
            New capture
          </Button>
        }
      />

      {/* On small screens an open capture takes the whole view, so the toolbar steps aside. */}
      <div className={cn(selectedId && "hidden lg:block")}>
        <CaptureFiltersBar
          filters={filters}
          workspaces={workspaces}
          tags={tags}
          onChange={changeFilters}
          onClear={() => router.replace(urlFor(EMPTY_FILTERS, null), { scroll: false })}
        />
      </div>

      <div className={cn(selectedId && "hidden lg:block")}>
        <ActiveTagFilters
          tagIds={filters.tagIds}
          tags={tags}
          onRemove={(id) => changeFilters({ tagIds: filters.tagIds.filter((t) => t !== id) })}
        />
      </div>

      <div className="grid gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        {/* On small screens the detail replaces the list instead of sitting beside it. */}
        <div className={cn("scroll-subtle min-h-0 lg:overflow-y-auto lg:pr-1", selectedId && "hidden lg:block")}>
          <CaptureList
            captures={list.data}
            isLoading={list.isLoading}
            error={list.error}
            onRetry={() => void list.refetch()}
            errorAction={missing ? { label: missing.label, onClick: () => changeFilters(missing.clear) } : undefined}
            workspaces={workspaces}
            selectedId={selectedId}
            hrefFor={(id) => urlFor(filters, id)}
            hasActiveFilters={hasActiveFilters}
            favoritesOnly={favoritesOnly}
            onClearFilters={() => router.replace(urlFor(EMPTY_FILTERS, null), { scroll: false })}
            onCreate={() => setCreating(true)}
            page={filters.page}
            onPageChange={(page) => changeFilters({ page })}
          />
        </div>

        {selectedId ? (
          <section
            aria-label="Capture detail"
            className="scroll-subtle min-h-0 min-w-0 lg:overflow-y-auto lg:rounded-md lg:border lg:border-border lg:bg-card lg:p-6"
          >
            <CaptureDetail
              key={selectedId}
              captureId={selectedId}
              placeholder={list.data?.find((c) => c.id === selectedId)}
              backHref={listHref}
              onDeleted={() => router.replace(listHref, { scroll: false })}
              onUnfavorited={favoritesOnly ? () => router.replace(listHref, { scroll: false }) : undefined}
            />
          </section>
        ) : (
          <p className="hidden rounded-md border border-dashed border-border px-6 py-16 text-center text-sm text-muted-foreground lg:block">
            Select a capture to read it.
          </p>
        )}
      </div>

      <CaptureEditorDialog
        open={creating}
        onOpenChange={setCreating}
        defaultWorkspaceId={filters.workspaceId}
        onSaved={(capture) => router.push(urlFor(filters, capture.id), { scroll: false })}
      />
    </PageContainer>
  );
}
