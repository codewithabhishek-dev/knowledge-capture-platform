"use client";

import { useState } from "react";
import Link from "next/link";
import { MoreHorizontal, Pencil, Plus, Search, Star, Tags as TagsIcon, Trash2 } from "lucide-react";
import type { Tag } from "@knowledge-capture/shared";
import { EmptyState } from "@/components/shared/empty-state";
import { PageContainer } from "@/components/shared/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { DeleteTagDialog } from "@/features/tags/delete-tag-dialog";
import { TagLabel } from "@/features/tags/tag-label";
import { TagFormDialog } from "@/features/tags/tag-form-dialog";
import { favouritesFirst, useSetTagFavorite, useTags } from "@/features/tags/use-tags";
import { cn } from "@/lib/utils";
import { tagHref } from "@/lib/dashboard-navigation";
import { formatDate } from "@/lib/format-date";

// Per-tag capture counts are not offered by the API (only one request per tag would give
// them), so rows show the creation date instead.
export function TagsView() {
  const { data: tags, isLoading, error, refetch } = useTags();
  const setFavorite = useSetTagFavorite();
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<Tag | null>(null);
  const [deleting, setDeleting] = useState<Tag | null>(null);

  const query = search.trim().toLowerCase();
  // Filtering the loaded list locally: tags are few and already cached.
  const visible = favouritesFirst(tags?.filter((tag) => tag.name.toLowerCase().includes(query)) ?? []);

  function toggleFavorite(tag: Tag) {
    setFavorite.mutate(
      { id: tag.id, isFavorite: !tag.is_favorite },
      { onError: (e) => toast.error(e.message) },
    );
  }

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader
        title="Tags"
        description="Label captures to find them later."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" />
            New tag
          </Button>
        }
      />

      {isLoading ? (
        <div className="space-y-1" aria-busy="true" aria-label="Loading tags">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-11" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="space-y-2 text-sm">
          <p className="text-destructive">{error.message}</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : tags?.length === 0 ? (
        <EmptyState icon={TagsIcon} title="No tags yet" description="Create a tag, then add it to your captures.">
          <Button size="sm" onClick={() => setCreating(true)}>
            New tag
          </Button>
        </EmptyState>
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter tags"
              aria-label="Filter tags"
              className="h-9 pl-8"
            />
          </div>

          {visible.length === 0 ? (
            <p role="status" className="rounded-md border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
              No tags match &ldquo;{search.trim()}&rdquo;.
            </p>
          ) : (
            <ul
              aria-label="Tags"
              className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card backdrop-blur-md"
            >
              {visible.map((tag) => (
                <li key={tag.id} className="flex items-center gap-2 pr-2 transition-colors duration-150 hover:bg-accent/60">
                  <Link
                    href={tagHref(tag.id)}
                    className="flex min-w-0 flex-1 items-baseline gap-3 rounded-md px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <TagLabel tag={tag} className="text-sm" />
                    <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                      Created {formatDate(tag.created_at)}
                    </span>
                    <span className="sr-only">, view captures with this tag</span>
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={tag.is_favorite ? `Remove ${tag.name} from favourites` : `Add ${tag.name} to favourites`}
                    aria-pressed={tag.is_favorite}
                    disabled={setFavorite.isPending && setFavorite.variables?.id === tag.id}
                    onClick={() => toggleFavorite(tag)}
                  >
                    <Star aria-hidden="true" className={cn(tag.is_favorite && "fill-current text-amber-500")} />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${tag.name}`}>
                        <MoreHorizontal aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setRenaming(tag)}>
                        <Pencil aria-hidden="true" />
                        Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(tag)}>
                        <Trash2 aria-hidden="true" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <TagFormDialog open={creating} onOpenChange={setCreating} />
      {/* Keyed so the rename form always starts from the tag being renamed. */}
      {renaming && (
        <TagFormDialog key={renaming.id} open tag={renaming} onOpenChange={(open) => !open && setRenaming(null)} />
      )}
      {deleting && (
        <DeleteTagDialog tag={deleting} open onOpenChange={(open) => !open && setDeleting(null)} />
      )}
    </PageContainer>
  );
}
