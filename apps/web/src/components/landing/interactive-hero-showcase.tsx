"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import { Command } from "lucide-react";
import { cn } from "@/lib/utils";
import { ShowcaseCommandPalette } from "@/components/landing/showcase-command-palette";
import { ShowcaseDashboard } from "@/components/landing/showcase-dashboard";
import { ShowcaseDetail } from "@/components/landing/showcase-detail";
import { ShowcaseList } from "@/components/landing/showcase-list";
import { ShowcaseSidebar, type ShowcaseView } from "@/components/landing/showcase-sidebar";
import {
  NO_FILTERS,
  PREVIEW_CAPTURES,
  applyPatch,
  matchesFilters,
  type CaptureFilters,
  type PreviewCapture,
} from "@/components/landing/hero-preview-data";

// Max parallax offset in degrees, per the interaction spec.
const PARALLAX_DEG = 2;
const subscribeToHydration = () => () => {};
const getHydrationSnapshot = () => true;
const getServerHydrationSnapshot = () => false;

type InteractiveHeroShowcaseProps = {
  /** False when the showcase is only decoration (e.g. a page background): no global shortcuts. */
  interactive?: boolean;
};

export function InteractiveHeroShowcase({ interactive = true }: InteractiveHeroShowcaseProps) {
  const [captures, setCaptures] = useState(PREVIEW_CAPTURES);
  const [view, setView] = useState<ShowcaseView>("captures");
  const [filters, setFilters] = useState<CaptureFilters>(NO_FILTERS);
  const [selectedId, setSelectedId] = useState(PREVIEW_CAPTURES[0].id);
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    getHydrationSnapshot,
    getServerHydrationSnapshot,
  );
  const [workspacesOpen, setWorkspacesOpen] = useState(true);
  const [tagsOpen, setTagsOpen] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const windowRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const onScreen = useRef(false);
  const reduceMotion = useReducedMotion();

  const visible = useMemo(
    () => captures.filter((c) => matchesFilters(c, filters)),
    [captures, filters],
  );
  const selected = visible.find((c) => c.id === selectedId) ?? visible[0];

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const springX = useSpring(pointerX, { stiffness: 120, damping: 20 });
  const springY = useSpring(pointerY, { stiffness: 120, damping: 20 });
  const parallaxRotateX = useTransform(springY, (v) => v * -PARALLAX_DEG);
  const parallaxRotateY = useTransform(springX, (v) => v * PARALLAX_DEG);

  function handlePointerMove(event: MouseEvent<HTMLDivElement>) {
    // Hold the tilt still while the pointer is over the window or palette: a window that
    // keeps rotating moves its buttons out from under the cursor and makes clicks miss.
    if (reduceMotion) return;
    if (tiltRef.current?.contains(event.target as Node)) {
      // Stop the springs where they are, otherwise they keep drifting toward the last target.
      for (const [target, spring] of [[pointerX, springX], [pointerY, springY]] as const) {
        target.set(spring.get());
        spring.jump(spring.get());
      }
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    pointerX.set(((event.clientX - rect.left) / rect.width) * 2 - 1);
    pointerY.set(((event.clientY - rect.top) / rect.height) * 2 - 1);
  }

  function resetPointer() {
    pointerX.set(0);
    pointerY.set(0);
  }

  function updateCapture(id: string, patch: Partial<PreviewCapture>) {
    setCaptures((current) => current.map((c) => (c.id === id ? applyPatch(c, patch) : c)));
  }

  function deleteCapture(id: string) {
    setCaptures((current) => current.filter((c) => c.id !== id));
  }

  // Changing filters can hide the open capture; selection then falls back to the first match.
  function showLibrary(nextFilters: CaptureFilters) {
    setView("captures");
    setFilters(nextFilters);
  }

  function selectWorkspace(id: string) {
    showLibrary({ ...filters, workspaceId: id });
  }

  function toggleTag(id: string) {
    const tagIds = filters.tagIds.includes(id) ? filters.tagIds.filter((t) => t !== id) : [...filters.tagIds, id];
    showLibrary({ ...filters, tagIds });
  }

  function jumpTo(id: string) {
    showLibrary(NO_FILTERS);
    setSelectedId(id);
  }

  function resetDemo() {
    setCaptures(PREVIEW_CAPTURES);
    setView("captures");
    setFilters(NO_FILTERS);
    setSelectedId(PREVIEW_CAPTURES[0].id);
  }

  function closePalette() {
    setPaletteOpen(false);
    windowRef.current?.focus();
  }

  // ⌘K / Ctrl+K and Escape work anywhere on the page while the showcase is visible,
  // so visitors don't have to click into it first. Off-screen, the browser keeps its shortcut.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    // Without IntersectionObserver (old browsers, jsdom), treat the showcase as on screen.
    if (typeof IntersectionObserver === "undefined") {
      onScreen.current = true;
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      onScreen.current = entry.isIntersecting;
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!interactive) return;
    function handleShortcut(event: globalThis.KeyboardEvent) {
      if (!onScreen.current) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (paletteOpen) closePalette();
        else setPaletteOpen(true);
      } else if (event.key === "Escape" && paletteOpen) {
        closePalette();
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [paletteOpen, interactive]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // Arrow keys belong to text fields (palette, search, edit form) while typing.
    if (paletteOpen || view !== "captures") return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (!selected || visible.length === 0) return;
    event.preventDefault();
    const step = event.key === "ArrowDown" ? 1 : -1;
    const index = visible.findIndex((c) => c.id === selected.id);
    setSelectedId(visible[Math.min(Math.max(index + step, 0), visible.length - 1)].id);
  }

  return (
    <MotionConfig reducedMotion="user">
      {/* overflow-clip, not overflow-hidden: hidden boxes can still be scrolled by focus, which
          shifted the whole showcase out from under the pointer. */}
      <div
        ref={rootRef}
        className="hero-window-mask relative mx-auto w-full max-w-[1100px] overflow-clip [perspective:2000px]"
        onMouseMove={handlePointerMove}
        onMouseLeave={resetPointer}
      >
        <div
          className="pointer-events-none absolute left-1/2 top-1/3 -z-10 h-[420px] w-[720px] max-w-full -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(closest-side,rgba(120,119,198,0.12),transparent)]"
          aria-hidden="true"
        />
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="absolute left-1/2 top-0 z-20 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.08] bg-[#141519]/90 px-3 py-1 text-[11px] text-muted-foreground shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07)] backdrop-blur transition-colors hover:text-foreground"
        >
          <span className="size-1.5 rounded-full bg-[#7877c6]" aria-hidden="true" />
          Interactive preview · sample data
          <span className="hidden items-center gap-1 sm:flex">
            · Click items or press
            <kbd className="flex items-center font-sans text-foreground">
              <Command size={10} aria-hidden="true" />K
            </kbd>
            / <kbd className="font-sans text-foreground">Ctrl K</kbd>
          </span>
        </button>
        <motion.div
          style={{ rotateX: parallaxRotateX, rotateY: parallaxRotateY, transformStyle: "preserve-3d" }}
          // pointer-events-none: in a tilted 3D context the top-left of the window sits behind its
          // own wrapper, which would otherwise swallow clicks. Only the window and palette take events.
          className="pointer-events-none px-1 pb-6 pt-8 md:px-10 md:pb-0 md:pt-14"
        >
          {/* Flat card on mobile, 3D-tilted window from md up. The palette sits in this
              layer, not inside the window, so it can be pushed forward in Z. */}
          <div
            ref={tiltRef}
            className={cn(
              "pointer-events-none relative origin-center [transform-style:preserve-3d]",
              "md:[transform:rotateX(22deg)_rotateY(-12deg)_rotateZ(12deg)_scale(1.04)]",
            )}
          >
            <div
              ref={windowRef}
              role="group"
              aria-label="Interactive preview of the capture library. Use the up and down arrow keys to move between captures, or press Command K to search."
              tabIndex={0}
              data-hydrated={hydrated ? "true" : undefined}
              onKeyDown={handleKeyDown}
              className={cn(
                "pointer-events-auto relative flex h-[500px] overflow-clip rounded-md border border-white/[0.08] bg-[#141519] text-left text-[13px] text-foreground outline-none md:h-[540px]",
                "shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07),0_40px_120px_-30px_rgba(0,0,0,0.9)]",
                "focus-visible:ring-2 focus-visible:ring-ring/60",
              )}
            >
              <ShowcaseSidebar
                captures={captures}
                view={view}
                filters={filters}
                workspacesOpen={workspacesOpen}
                tagsOpen={tagsOpen}
                onShowDashboard={() => setView("dashboard")}
                onShowAll={() => showLibrary(NO_FILTERS)}
                onSelectWorkspace={selectWorkspace}
                onToggleTag={toggleTag}
                onToggleWorkspaces={() => setWorkspacesOpen((open) => !open)}
                onToggleTags={() => setTagsOpen((open) => !open)}
                onOpenSearch={() => setPaletteOpen(true)}
              />
              {view === "dashboard" ? (
                <ShowcaseDashboard captures={captures} onOpenCapture={jumpTo} onOpenWorkspace={selectWorkspace} />
              ) : (
                <>
                  <ShowcaseList
                    captures={visible}
                    filters={filters}
                    onFiltersChange={(next) => setFilters(next)}
                    selectedId={selected?.id}
                    onSelect={setSelectedId}
                  />
                  <ShowcaseDetail capture={selected} onUpdate={updateCapture} onDelete={deleteCapture} />
                </>
              )}
              <AnimatePresence>
                {paletteOpen && (
                  <motion.div
                    className="absolute inset-0 z-10 bg-black/45 backdrop-blur-[2px]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    onClick={closePalette}
                    aria-hidden="true"
                  />
                )}
              </AnimatePresence>
            </div>
            <div
              className="pointer-events-none absolute inset-0 flex items-start justify-center pt-16 [transform-style:preserve-3d]"
            >
              <AnimatePresence>
                {paletteOpen && (
                  <ShowcaseCommandPalette
                    captures={captures}
                    onJump={jumpTo}
                    onShowDashboard={() => setView("dashboard")}
                    onShowAll={() => showLibrary(NO_FILTERS)}
                    onSelectWorkspace={selectWorkspace}
                    onReset={resetDemo}
                    onClose={closePalette}
                  />
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
