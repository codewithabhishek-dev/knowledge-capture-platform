"use client";

import { useEffect, useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import type { CaptureContentFormat, CaptureType, Tag, Workspace } from "@knowledge-capture/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CAPTURE_TYPE_LABELS, CONTENT_FORMAT_LABELS } from "@/features/captures/capture-labels";
import {
  countActiveFilters,
  type CaptureFilters,
  type CaptureSort,
} from "@/features/captures/capture-query";
import { TagPicker } from "@/features/captures/tag-picker";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

const ALL = "all";

const SORT_LABELS: Record<CaptureSort, string> = {
  created_desc: "Newest first",
  created_asc: "Oldest first",
  updated_desc: "Recently updated",
  relevance: "Best match",
};

interface CaptureFiltersProps {
  filters: CaptureFilters;
  workspaces: Workspace[];
  tags: Tag[];
  /** Merges a change into the URL. Any change other than `page` resets paging. */
  onChange: (changes: Partial<CaptureFilters>) => void;
  onClear: () => void;
}

// Search, workspace and sort stay on the toolbar; the rarer filters live in a popover.
export function CaptureFiltersBar({ filters, workspaces, tags, onChange, onClear }: CaptureFiltersProps) {
  const [text, setText] = useState(filters.q);
  const debounced = useDebouncedValue(text, 300);
  const activeCount = countActiveFilters(filters);

  // Typing updates the URL after a pause; the URL stays the source of truth.
  useEffect(() => {
    if (debounced.trim() !== filters.q.trim()) onChange({ q: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced text
  }, [debounced]);

  // Keep the box in sync when the URL changes elsewhere (clear filters, back button).
  // Adjusting state during render avoids an extra effect pass.
  const [seenQuery, setSeenQuery] = useState(filters.q);
  if (seenQuery !== filters.q) {
    setSeenQuery(filters.q);
    if (text.trim() !== filters.q.trim()) setText(filters.q);
  }

  const sorts: CaptureSort[] = filters.q.trim()
    ? ["relevance", "created_desc", "created_asc", "updated_desc"]
    : ["created_desc", "created_asc", "updated_desc"];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-48 flex-1">
        <Search
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search captures"
          aria-label="Search captures"
          maxLength={200}
          className="h-11 pl-8 sm:h-9"
        />
      </div>

      <Select
        value={filters.workspaceId ?? ALL}
        onValueChange={(v) => onChange({ workspaceId: v === ALL ? null : v })}
      >
        <SelectTrigger className="h-11 w-full sm:h-9 sm:w-44" aria-label="Workspace">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All workspaces</SelectItem>
          {workspaces.map((w) => (
            <SelectItem key={w.id} value={w.id}>
              {w.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={filters.sort} onValueChange={(v) => onChange({ sort: v as CaptureSort })}>
        <SelectTrigger className="h-11 w-[calc(50%-0.25rem)] sm:h-9 sm:w-40" aria-label="Sort captures">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {sorts.map((s) => (
            <SelectItem key={s} value={s}>
              {SORT_LABELS[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="h-11 flex-1 gap-1.5 bg-glass-field sm:h-9 sm:flex-none">
            <SlidersHorizontal aria-hidden="true" />
            Filters
            {activeCount > 0 && (
              <Badge variant="secondary" className="rounded-md px-1.5">
                {activeCount}
              </Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[calc(100vw-2rem)] gap-4 p-4 sm:w-80">
          <div className="grid gap-1.5">
            <Label htmlFor="filter-type">Type</Label>
            <Select
              value={filters.captureType ?? ALL}
              onValueChange={(v) => onChange({ captureType: v === ALL ? null : (v as CaptureType) })}
            >
              <SelectTrigger id="filter-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Any type</SelectItem>
                {(Object.keys(CAPTURE_TYPE_LABELS) as CaptureType[]).map((t) => (
                  <SelectItem key={t} value={t}>
                    {CAPTURE_TYPE_LABELS[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="filter-format">Format</Label>
            <Select
              value={filters.contentFormat ?? ALL}
              onValueChange={(v) => onChange({ contentFormat: v === ALL ? null : (v as CaptureContentFormat) })}
            >
              <SelectTrigger id="filter-format" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Any format</SelectItem>
                {(Object.keys(CONTENT_FORMAT_LABELS) as CaptureContentFormat[]).map((f) => (
                  <SelectItem key={f} value={f}>
                    {CONTENT_FORMAT_LABELS[f]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="filter-from">Created from</Label>
              <Input
                id="filter-from"
                type="date"
                value={filters.createdFrom ?? ""}
                max={filters.createdTo ?? undefined}
                onChange={(e) => onChange({ createdFrom: e.target.value || null })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="filter-to">Created to</Label>
              <Input
                id="filter-to"
                type="date"
                value={filters.createdTo ?? ""}
                min={filters.createdFrom ?? undefined}
                onChange={(e) => onChange({ createdTo: e.target.value || null })}
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>Tags (must have all selected)</Label>
            <div className="rounded-md border border-border">
              <TagPicker tags={tags} selectedIds={filters.tagIds} onChange={(ids) => onChange({ tagIds: ids })} />
            </div>
          </div>
          <Button variant="ghost" size="sm" disabled={activeCount === 0} onClick={onClear}>
            Clear filters
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  );
}
