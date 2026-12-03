import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { ChevronDown, Eye, Folder, Inbox, Library, Search, Star, User, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  NAV_VIEWS,
  WORKSPACES,
  matchesView,
  type NavKey,
  type PreviewCapture,
  type ViewKey,
} from "@/components/landing/hero-preview-data";

const NAV_ICON: Record<NavKey, LucideIcon> = {
  library: Library,
  unread: Inbox,
  mine: User,
  review: Eye,
  starred: Star,
};

type ShowcaseSidebarProps = {
  captures: PreviewCapture[];
  view: ViewKey;
  onChangeView: (view: ViewKey) => void;
  workspacesOpen: boolean;
  onToggleWorkspaces: () => void;
  onOpenSearch: () => void;
};

export function ShowcaseSidebar({
  captures,
  view,
  onChangeView,
  workspacesOpen,
  onToggleWorkspaces,
  onOpenSearch,
}: ShowcaseSidebarProps) {
  const countFor = (key: ViewKey) => captures.filter((c) => matchesView(c, key)).length;

  return (
    <nav
      aria-label="Preview library navigation"
      className="hidden w-[205px] shrink-0 flex-col border-r border-white/[0.08] bg-[#0f1013] p-2 lg:flex"
    >
      <div className="mb-2 flex items-center justify-between px-1.5 py-1">
        <span className="flex items-center gap-2 text-xs font-medium">
          <span className="grid size-5 place-items-center rounded-md bg-primary text-[10px] font-semibold text-primary-foreground">
            K
          </span>
          Personal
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
        {NAV_VIEWS.map(({ key, label }) => {
          const Icon = NAV_ICON[key];
          return (
            <NavButton key={key} active={view === key} count={countFor(key)} onClick={() => onChangeView(key)}>
              <Icon size={14} aria-hidden="true" />
              {label}
            </NavButton>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={onToggleWorkspaces}
        aria-expanded={workspacesOpen}
        className="mt-4 flex items-center gap-1 px-1.5 py-1 text-[11px] font-medium text-subtle transition-colors hover:text-foreground"
      >
        Workspaces
        <ChevronDown
          size={12}
          className={cn("transition-transform", !workspacesOpen && "-rotate-90")}
          aria-hidden="true"
        />
      </button>
      {workspacesOpen && (
        <ul className="flex flex-col gap-0.5">
          {WORKSPACES.map((name) => (
            <NavButton key={name} active={view === name} count={countFor(name)} onClick={() => onChangeView(name)}>
              <Folder size={14} aria-hidden="true" />
              {name}
            </NavButton>
          ))}
        </ul>
      )}
    </nav>
  );
}

function NavButton({
  active,
  count,
  onClick,
  children,
}: {
  active: boolean;
  count: number;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? "true" : undefined}
        className={cn(
          "relative flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-[13px] transition-colors",
          active ? "text-foreground" : "text-muted-foreground hover:bg-[#191b20] hover:text-foreground",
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
        <span className="relative text-[11px] tabular-nums text-subtle">{count}</span>
      </button>
    </li>
  );
}
