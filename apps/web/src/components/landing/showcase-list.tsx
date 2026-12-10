import { Globe, Search, StickyNote, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  WORKSPACES,
  contentPreview,
  formatShortDate,
  sourceDomain,
  tagName,
  workspaceName,
  type CaptureFilters,
  type PreviewCapture,
} from "@/components/landing/hero-preview-data";

type ShowcaseListProps = {
  captures: PreviewCapture[];
  filters: CaptureFilters;
  onFiltersChange: (filters: CaptureFilters) => void;
  selectedId: string | undefined;
  onSelect: (id: string) => void;
};

export function ShowcaseList({ captures, filters, onFiltersChange, selectedId, onSelect }: ShowcaseListProps) {
  const workspaceFilter = filters.workspaceId;
  const hasFilters = workspaceFilter !== null || filters.tagIds.length > 0;

  return (
    <section
      aria-label="Captures"
      className="flex w-[250px] shrink-0 flex-col border-r border-white/[0.08] bg-[#141519] max-sm:w-[42%] lg:w-[310px]"
    >
      <header className="flex h-10 items-center gap-2 border-b border-white/[0.08] px-3">
        <h3 className="text-xs font-medium">{workspaceFilter ? workspaceName(workspaceFilter) : "All Captures"}</h3>
        <span className="text-[11px] tabular-nums text-subtle">{captures.length}</span>
      </header>
      <div className="flex flex-col gap-1.5 border-b border-white/[0.08] p-1.5">
        <label className="relative block">
          <span className="sr-only">Search captures by title or content</span>
          <Search size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <Input
            value={filters.query}
            onChange={(event) => onFiltersChange({ ...filters, query: event.target.value })}
            placeholder="Search captures…"
            className="h-7 border-white/[0.08] bg-[#0f1013] pl-7 text-xs md:text-xs"
          />
        </label>
        {/* Sidebar is hidden below lg, so workspaces stay reachable here on small screens. */}
        <div role="group" aria-label="Filter by workspace" className="flex gap-1 overflow-x-auto [scrollbar-width:none] lg:hidden">
          {[null, ...WORKSPACES.map((w) => w.id)].map((id) => (
            <button
              key={id ?? "all"}
              type="button"
              aria-pressed={workspaceFilter === id}
              onClick={() => onFiltersChange({ ...filters, workspaceId: id })}
              className={cn(
                "shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] transition-colors",
                workspaceFilter === id
                  ? "border-white/[0.16] bg-[#1e2028] text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {id ? workspaceName(id) : "All"}
            </button>
          ))}
        </div>
        {hasFilters && (
          <div className="flex flex-wrap gap-1" aria-label="Active filters">
            {workspaceFilter && (
              <FilterChip
                label={workspaceName(workspaceFilter)}
                onRemove={() => onFiltersChange({ ...filters, workspaceId: null })}
              />
            )}
            {filters.tagIds.map((id) => (
              <FilterChip
                key={id}
                label={`#${tagName(id)}`}
                onRemove={() => onFiltersChange({ ...filters, tagIds: filters.tagIds.filter((t) => t !== id) })}
              />
            ))}
          </div>
        )}
      </div>
      {captures.length === 0 ? (
        <p role="status" className="p-4 text-xs text-muted-foreground">
          No captures match your search or filters.
        </p>
      ) : (
        <ul className="flex-1 overflow-hidden p-1.5">
          {captures.map((capture) => (
            <CaptureRow key={capture.id} capture={capture} active={capture.id === selectedId} onSelect={onSelect} />
          ))}
        </ul>
      )}
    </section>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <Badge variant="outline" className="h-5 gap-0.5 border-white/[0.12] bg-[#1e2028] pr-0.5 text-[11px] text-foreground">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove filter ${label}`}
        className="rounded-sm p-0.5 text-subtle hover:text-foreground"
      >
        <X size={10} aria-hidden="true" />
      </button>
    </Badge>
  );
}

function CaptureRow({
  capture,
  active,
  onSelect,
}: {
  capture: PreviewCapture;
  active: boolean;
  onSelect: (id: string) => void;
}) {
  const domain = sourceDomain(capture.sourceUrl);
  const SourceIcon = domain ? Globe : StickyNote;
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(capture.id)}
        aria-pressed={active}
        className={cn(
          "flex w-full flex-col gap-0.5 rounded-md border px-2 py-1.5 text-left transition-colors",
          active
            ? "border-white/[0.08] bg-[#1e2028] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07)]"
            : "border-transparent hover:bg-[#191b20]",
        )}
      >
        <span className="line-clamp-2 text-[13px] text-foreground sm:truncate">{capture.title}</span>
        <span className="truncate text-[11px] text-subtle max-sm:hidden">{contentPreview(capture.content)}</span>
        <span className="flex items-center gap-1.5 text-[11px] text-subtle">
          <SourceIcon size={11} className="shrink-0" aria-hidden="true" />
          <span className="truncate">{domain ?? "Note"}</span>
          <span className="ml-auto shrink-0 tabular-nums">{formatShortDate(capture.createdAt)}</span>
        </span>
        <span className="flex gap-1 truncate text-[11px] text-subtle max-sm:hidden">
          <span className="truncate">{workspaceName(capture.workspaceId)}</span>
          {capture.tagIds.map((id) => (
            <span key={id}>#{tagName(id)}</span>
          ))}
        </span>
      </button>
    </li>
  );
}
