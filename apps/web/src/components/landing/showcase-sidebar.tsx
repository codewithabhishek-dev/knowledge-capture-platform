import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { ChevronDown, Folder, Hash, LayoutDashboard, Library, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { TAGS, WORKSPACES, type CaptureFilters, type PreviewCapture } from "@/components/landing/hero-preview-data";

export type ShowcaseView = "dashboard" | "captures";

type ShowcaseSidebarProps = {
  captures: PreviewCapture[];
  view: ShowcaseView;
  filters: CaptureFilters;
  workspacesOpen: boolean;
  tagsOpen: boolean;
  onShowDashboard: () => void;
  onShowAll: () => void;
  onSelectWorkspace: (id: string) => void;
  onToggleTag: (id: string) => void;
  onToggleWorkspaces: () => void;
  onToggleTags: () => void;
  onOpenSearch: () => void;
};

export function ShowcaseSidebar({
  captures,
  view,
  filters,
  workspacesOpen,
  tagsOpen,
  onShowDashboard,
  onShowAll,
  onSelectWorkspace,
  onToggleTag,
  onToggleWorkspaces,
  onToggleTags,
  onOpenSearch,
}: ShowcaseSidebarProps) {
  const inLibrary = view === "captures";

  return (
    <nav
      aria-label="Preview navigation"
      className="hidden w-[205px] shrink-0 flex-col gap-0.5 border-r border-white/[0.08] bg-[#0f1013] p-2 lg:flex"
    >
      <div className="mb-2 flex items-center justify-between px-1.5 py-1">
        <span className="flex items-center gap-2 text-xs font-medium">
          <span className="grid size-5 place-items-center rounded-md bg-primary text-[10px] font-semibold text-primary-foreground">
            K
          </span>
          Knowledge
        </span>
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search captures, Command K"
          className="flex items-center gap-1 rounded-md px-1 py-0.5 text-subtle transition-colors hover:bg-[#191b20] hover:text-foreground"
        >
          <Search size={13} aria-hidden="true" />
          <kbd className="font-sans text-[10px]">⌘K</kbd>
        </button>
      </div>
      <ul className="flex flex-col gap-0.5">
        <NavButton active={view === "dashboard"} onClick={onShowDashboard}>
          <LayoutDashboard size={14} aria-hidden="true" />
          Dashboard
        </NavButton>
        <NavButton
          active={inLibrary && !filters.workspaceId}
          count={captures.length}
          onClick={onShowAll}
        >
          <Library size={14} aria-hidden="true" />
          All Captures
        </NavButton>
      </ul>
      <SectionToggle label="Workspaces" open={workspacesOpen} onToggle={onToggleWorkspaces} />
      {workspacesOpen && (
        <ul className="flex flex-col gap-0.5">
          {WORKSPACES.map((workspace) => (
            <NavButton
              key={workspace.id}
              active={inLibrary && filters.workspaceId === workspace.id}
              count={captures.filter((c) => c.workspaceId === workspace.id).length}
              onClick={() => onSelectWorkspace(workspace.id)}
            >
              <Folder size={14} aria-hidden="true" />
              {workspace.name}
            </NavButton>
          ))}
        </ul>
      )}
      <SectionToggle label="Tags" open={tagsOpen} onToggle={onToggleTags} />
      {tagsOpen && (
        <ul className="flex flex-col gap-0.5">
          {TAGS.map((tag) => (
            <NavButton
              key={tag.id}
              pressed={inLibrary && filters.tagIds.includes(tag.id)}
              count={captures.filter((c) => c.tagIds.includes(tag.id)).length}
              onClick={() => onToggleTag(tag.id)}
            >
              <Hash size={14} aria-hidden="true" />
              {tag.name}
            </NavButton>
          ))}
        </ul>
      )}
    </nav>
  );
}

function SectionToggle({ label, open, onToggle }: { label: string; open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="mt-3 flex items-center gap-1 px-1.5 py-1 text-[11px] font-medium text-subtle transition-colors hover:text-foreground"
    >
      {label}
      <ChevronDown size={12} className={cn("transition-transform", !open && "-rotate-90")} aria-hidden="true" />
    </button>
  );
}

type NavButtonProps = {
  /** Current page/destination (single selection, animated pill). */
  active?: boolean;
  /** Toggle filter that can be on together with others (tags). */
  pressed?: boolean;
  count?: number;
  onClick: () => void;
  children: ReactNode;
};

function NavButton({ active = false, pressed, count, onClick, children }: NavButtonProps) {
  const highlighted = active || pressed;
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? "true" : undefined}
        aria-pressed={pressed}
        className={cn(
          "relative flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-[13px] transition-colors",
          highlighted ? "text-foreground" : "text-muted-foreground hover:bg-[#191b20] hover:text-foreground",
          pressed && "bg-[#1e2028]",
        )}
      >
        {active && (
          <motion.span
            layoutId="hero-nav-pill"
            className="absolute inset-0 rounded-md bg-[#1e2028] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07)]"
            transition={{ type: "spring", stiffness: 500, damping: 40 }}
          />
        )}
        <span className="relative flex min-w-0 flex-1 items-center gap-2 truncate">{children}</span>
        {count !== undefined && <span className="relative text-[11px] tabular-nums text-subtle">{count}</span>}
      </button>
    </li>
  );
}
