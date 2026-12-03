"use client";

import { useMemo, useState, type KeyboardEvent, type MouseEvent } from "react";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  BookOpenCheck,
  ChevronDown,
  CheckCircle2,
  Circle,
  CircleDot,
  Folder,
  Inbox,
  Library,
  Link2,
  ListFilter,
  MoreHorizontal,
  Search,
  Star,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  PREVIEW_CAPTURES,
  STATUS_LABEL,
  STATUS_ORDER,
  WORKSPACES,
  type CaptureStatus,
  type PreviewCapture,
} from "@/components/landing/hero-preview-data";

type ViewKey = "library" | "unread" | "reviewed" | (typeof WORKSPACES)[number];

const NAV_ITEMS: { key: ViewKey; label: string; icon: LucideIcon }[] = [
  { key: "library", label: "Library", icon: Library },
  { key: "unread", label: "Unread", icon: Inbox },
  { key: "reviewed", label: "Reviewed", icon: BookOpenCheck },
];

const STATUS_ICON: Record<CaptureStatus, { icon: LucideIcon; className: string }> = {
  unread: { icon: Circle, className: "text-subtle" },
  reading: { icon: CircleDot, className: "text-amber-300/90" },
  reviewed: { icon: CheckCircle2, className: "text-primary" },
};

// Same view rules for the list and for keyboard navigation.
function matchesView(capture: PreviewCapture, view: ViewKey) {
  if (view === "library") return true;
  if (view === "unread") return capture.status === "unread";
  if (view === "reviewed") return capture.status === "reviewed";
  return capture.workspace === view;
}

function StatusIcon({ status, size = 14 }: { status: CaptureStatus; size?: number }) {
  const { icon: Icon, className } = STATUS_ICON[status];
  return <Icon size={size} className={className} aria-hidden="true" />;
}

// Max parallax offset in degrees, per the interaction spec.
const PARALLAX_DEG = 2;

export function HeroProductWindow() {
  const [captures, setCaptures] = useState(PREVIEW_CAPTURES);
  const [view, setView] = useState<ViewKey>("library");
  const [selectedId, setSelectedId] = useState(PREVIEW_CAPTURES[0].id);
  const [workspacesOpen, setWorkspacesOpen] = useState(true);
  const reduceMotion = useReducedMotion();

  const visible = useMemo(() => captures.filter((c) => matchesView(c, view)), [captures, view]);
  const selected = visible.find((c) => c.id === selectedId) ?? visible[0];

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const springX = useSpring(pointerX, { stiffness: 120, damping: 20 });
  const springY = useSpring(pointerY, { stiffness: 120, damping: 20 });
  const parallaxRotateX = useTransform(springY, (v) => v * -PARALLAX_DEG);
  const parallaxRotateY = useTransform(springX, (v) => v * PARALLAX_DEG);

  function handlePointerMove(event: MouseEvent<HTMLDivElement>) {
    if (reduceMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    pointerX.set(((event.clientX - rect.left) / rect.width) * 2 - 1);
    pointerY.set(((event.clientY - rect.top) / rect.height) * 2 - 1);
  }

  function resetPointer() {
    pointerX.set(0);
    pointerY.set(0);
  }

  function changeView(next: ViewKey) {
    setView(next);
    const first = captures.find((c) => matchesView(c, next));
    if (first) setSelectedId(first.id);
  }

  function cycleStatus(id: string) {
    setCaptures((current) =>
      current.map((c) => {
        if (c.id !== id) return c;
        const next = STATUS_ORDER[(STATUS_ORDER.indexOf(c.status) + 1) % STATUS_ORDER.length];
        return { ...c, status: next, unread: next === "unread" };
      }),
    );
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (!selected || visible.length === 0) return;
    event.preventDefault();
    const step = event.key === "ArrowDown" ? 1 : -1;
    const index = visible.findIndex((c) => c.id === selected.id);
    const next = visible[Math.min(Math.max(index + step, 0), visible.length - 1)];
    setSelectedId(next.id);
  }

  return (
    <div
      className="hero-window-mask relative mx-auto w-full max-w-[1100px] overflow-hidden [perspective:2000px]"
      onMouseMove={handlePointerMove}
      onMouseLeave={resetPointer}
    >
      <div
        className="pointer-events-none absolute left-1/2 top-1/3 -z-10 h-[420px] w-[720px] max-w-full -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(closest-side,rgba(189,205,167,0.12),transparent)]"
        aria-hidden="true"
      />
      <motion.div
        style={{ rotateX: parallaxRotateX, rotateY: parallaxRotateY, transformStyle: "preserve-3d" }}
        className="px-1 pb-6 pt-2 md:px-10 md:pb-0 md:pt-10"
      >
        {/* Flat card on mobile, 3D-tilted window from md up. */}
        <div
          role="group"
          aria-label="Interactive preview of the capture library. Use the up and down arrow keys to move between captures."
          tabIndex={0}
          onKeyDown={handleKeyDown}
          className={cn(
            "flex h-[460px] origin-center overflow-hidden rounded-xl border border-white/[0.08] bg-[#101216] text-left text-[13px] text-foreground outline-none",
            "shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07),0_40px_120px_-30px_rgba(0,0,0,0.9)]",
            "focus-visible:ring-2 focus-visible:ring-ring/60",
            "md:h-[540px] md:[transform:rotateX(22deg)_rotateY(-12deg)_rotateZ(12deg)_scale(1.05)]",
          )}
        >
          <Sidebar
            view={view}
            onChangeView={changeView}
            workspacesOpen={workspacesOpen}
            onToggleWorkspaces={() => setWorkspacesOpen((open) => !open)}
          />
          <CaptureList
            view={view}
            captures={visible}
            selectedId={selected?.id}
            onSelect={setSelectedId}
          />
          <DetailPane capture={selected} onCycleStatus={cycleStatus} />
        </div>
      </motion.div>
    </div>
  );
}

function Sidebar({
  view,
  onChangeView,
  workspacesOpen,
  onToggleWorkspaces,
}: {
  view: ViewKey;
  onChangeView: (view: ViewKey) => void;
  workspacesOpen: boolean;
  onToggleWorkspaces: () => void;
}) {
  return (
    <nav
      aria-label="Preview library navigation"
      className="hidden w-[190px] shrink-0 flex-col border-r border-white/[0.08] bg-[#0c0d10] p-2 sm:flex"
    >
      <div className="mb-2 flex items-center justify-between px-1.5 py-1">
        <span className="flex items-center gap-2 text-xs font-medium">
          <span className="grid size-5 place-items-center rounded-md bg-primary text-[10px] font-semibold text-primary-foreground">
            K
          </span>
          Personal
        </span>
        <Search size={13} className="text-subtle" aria-hidden="true" />
      </div>
      <LayoutGroup id="hero-sidebar">
        <ul className="flex flex-col gap-0.5">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => (
            <NavButton key={key} active={view === key} onClick={() => onChangeView(key)}>
              <Icon size={14} aria-hidden="true" />
              {label}
            </NavButton>
          ))}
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
              <NavButton key={name} active={view === name} onClick={() => onChangeView(name)}>
                <Folder size={14} aria-hidden="true" />
                {name}
              </NavButton>
            ))}
          </ul>
        )}
      </LayoutGroup>
    </nav>
  );
}

function NavButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? "true" : undefined}
        className={cn(
          "relative flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-[13px] transition-colors",
          active ? "text-foreground" : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground",
        )}
      >
        {active && (
          <motion.span
            layoutId="hero-nav-pill"
            className="absolute inset-0 rounded-md bg-[#1a1c22] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07)]"
            transition={{ type: "spring", stiffness: 500, damping: 40 }}
          />
        )}
        <span className="relative flex items-center gap-2">{children}</span>
      </button>
    </li>
  );
}

function CaptureList({
  view,
  captures,
  selectedId,
  onSelect,
}: {
  view: ViewKey;
  captures: PreviewCapture[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
}) {
  const heading = NAV_ITEMS.find((item) => item.key === view)?.label ?? view;
  return (
    <section
      aria-label={`${heading} captures`}
      className="flex w-[250px] shrink-0 flex-col border-r border-white/[0.08] bg-[#141519] max-sm:w-[44%] lg:w-[300px]"
    >
      <header className="flex h-10 items-center justify-between border-b border-white/[0.08] px-3">
        <span className="text-xs font-medium">{heading}</span>
        <ListFilter size={13} className="text-subtle" aria-hidden="true" />
      </header>
      {captures.length === 0 ? (
        <p className="p-4 text-xs text-muted-foreground">No captures in this view yet.</p>
      ) : (
        <ul className="flex-1 overflow-hidden p-1.5">
          {captures.map((capture) => {
            const active = capture.id === selectedId;
            return (
              <li key={capture.id}>
                <button
                  type="button"
                  onClick={() => onSelect(capture.id)}
                  aria-pressed={active}
                  className={cn(
                    "flex w-full flex-col gap-1 rounded-md border px-2 py-1.5 text-left transition-colors",
                    active
                      ? "border-white/[0.08] bg-[#1a1c22] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07)]"
                      : "border-transparent hover:bg-white/[0.03]",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <StatusIcon status={capture.status} />
                    <span className="font-mono text-[11px] tabular-nums text-subtle">{capture.id}</span>
                    <span className="ml-auto flex items-center gap-1.5 text-[11px] tabular-nums text-subtle">
                      {capture.unread && <span className="size-1.5 rounded-full bg-primary" aria-label="Unread" />}
                      {capture.savedAt}
                    </span>
                  </span>
                  <span className="truncate pl-[22px] text-[13px] text-foreground">{capture.title}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function DetailPane({
  capture,
  onCycleStatus,
}: {
  capture: PreviewCapture | undefined;
  onCycleStatus: (id: string) => void;
}) {
  if (!capture) {
    return (
      <section className="grid flex-1 place-items-center bg-[#141519] text-xs text-muted-foreground">
        Select a capture to see its details.
      </section>
    );
  }

  return (
    <section aria-label="Capture details" className="flex min-w-0 flex-1 flex-col bg-[#141519]">
      <header className="flex h-10 items-center justify-between border-b border-white/[0.08] px-4 text-xs">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          {capture.workspace}
          <span className="text-subtle">/</span>
          <span className="font-mono tabular-nums text-foreground">{capture.id}</span>
        </span>
        <span className="flex items-center gap-2 text-subtle">
          <Star size={13} aria-hidden="true" />
          <MoreHorizontal size={14} aria-hidden="true" />
        </span>
      </header>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={capture.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className="flex flex-1 flex-col gap-4 overflow-hidden p-4"
        >
          <div>
            <h3 className="text-base font-semibold tracking-[-0.02em]">{capture.title}</h3>
            <blockquote className="mt-2 border-l-2 border-primary/50 pl-3 text-[13px] leading-5 text-secondary">
              {capture.excerpt}
            </blockquote>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-subtle">
              <Link2 size={12} aria-hidden="true" />
              {capture.source}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => onCycleStatus(capture.id)}
              aria-label={`Status: ${STATUS_LABEL[capture.status]}. Click to change.`}
              className="flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#1a1c22] px-2 py-1 transition-colors hover:border-white/20"
            >
              <StatusIcon status={capture.status} size={13} />
              {STATUS_LABEL[capture.status]}
            </button>
            <Pill>{capture.priority} priority</Pill>
            <Pill>{capture.workspace}</Pill>
            {capture.tags.map((tag) => (
              <Pill key={tag}>#{tag}</Pill>
            ))}
          </div>
          <div className="mt-auto">
            <h4 className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-subtle">Activity</h4>
            <ul className="flex flex-col gap-2">
              {capture.activity.map((entry) => (
                <li key={`${entry.who}-${entry.what}`} className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[#20242b] text-[10px] text-foreground">
                    {entry.who[0]}
                  </span>
                  <span className="truncate">
                    <span className="text-foreground">{entry.who}</span> {entry.what}
                  </span>
                  <span className="ml-auto tabular-nums text-subtle">{entry.when}</span>
                </li>
              ))}
            </ul>
          </div>
        </motion.div>
      </AnimatePresence>
    </section>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-md border border-white/[0.08] bg-white/[0.02] px-2 py-1 text-muted-foreground">
      {children}
    </span>
  );
}
