import { useState, type KeyboardEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Folder, Globe, LayoutDashboard, Library, RotateCcw, Search, StickyNote } from "lucide-react";
import { cn } from "@/lib/utils";
import { WORKSPACES, workspaceName, type PreviewCapture } from "@/components/landing/hero-preview-data";

type Entry = { key: string; icon: ReactNode; label: string; hint?: string; run: () => void };

type ShowcaseCommandPaletteProps = {
  captures: PreviewCapture[];
  onJump: (id: string) => void;
  onShowDashboard: () => void;
  onShowAll: () => void;
  onSelectWorkspace: (id: string) => void;
  onReset: () => void;
  onClose: () => void;
};

// Escape is handled by the showcase's key handler, which also returns focus to it.
export function ShowcaseCommandPalette({
  captures,
  onJump,
  onShowDashboard,
  onShowAll,
  onSelectWorkspace,
  onReset,
  onClose,
}: ShowcaseCommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const needle = query.trim().toLowerCase();

  // Same full-text rule as the capture list: title or content.
  const captureEntries: Entry[] = captures
    .filter((c) => !needle || c.title.toLowerCase().includes(needle) || c.content.toLowerCase().includes(needle))
    .map((c) => ({
      key: c.id,
      icon: c.sourceUrl ? (
        <Globe size={14} className="text-subtle" aria-hidden="true" />
      ) : (
        <StickyNote size={14} className="text-subtle" aria-hidden="true" />
      ),
      label: c.title,
      hint: workspaceName(c.workspaceId),
      run: () => onJump(c.id),
    }));

  const icon = (Icon: typeof Folder) => <Icon size={14} className="text-subtle" aria-hidden="true" />;
  const actions: Entry[] = [
    { key: "go-dashboard", icon: icon(LayoutDashboard), label: "Go to Dashboard", run: onShowDashboard },
    { key: "go-all", icon: icon(Library), label: "Go to All Captures", run: onShowAll },
    ...WORKSPACES.map((w) => ({
      key: `go-${w.id}`,
      icon: icon(Folder),
      label: `Open workspace ${w.name}`,
      run: () => onSelectWorkspace(w.id),
    })),
    { key: "reset", icon: icon(RotateCcw), label: "Reset demo", run: onReset },
  ].filter((action) => !needle || action.label.toLowerCase().includes(needle));

  const entries = [...captureEntries, ...actions];
  const active = Math.min(cursor, entries.length - 1);

  function runEntry(entry: Entry) {
    entry.run();
    onClose();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setCursor(Math.min(Math.max(active + step, 0), entries.length - 1));
    } else if (event.key === "Enter" && entries[active]) {
      event.preventDefault();
      runEntry(entries[active]);
    }
  }

  function renderGroup(title: string, group: Entry[], offset: number) {
    if (group.length === 0) return null;
    return (
      <li role="presentation">
        <p className="px-2 pb-1 pt-2 text-[11px] font-medium text-subtle">{title}</p>
        <ul role="presentation">
          {group.map((entry, index) => {
            const position = offset + index;
            return (
              <li
                key={entry.key}
                id={`palette-option-${entry.key}`}
                role="option"
                aria-selected={position === active}
                onMouseEnter={() => setCursor(position)}
                onClick={() => runEntry(entry)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px]",
                  position === active ? "bg-[#1e2028] text-foreground" : "text-muted-foreground",
                )}
              >
                {entry.icon}
                <span className="truncate">{entry.label}</span>
                {entry.hint && <span className="ml-auto shrink-0 text-[11px] text-subtle">{entry.hint}</span>}
              </li>
            );
          })}
        </ul>
      </li>
    );
  }

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.16, ease: "easeOut" }}
      // z pushes the palette forward in 3D space, in front of the window.
      style={{ z: 36 }}
      className="pointer-events-auto w-[min(420px,calc(100%-24px))] overflow-hidden rounded-md border border-white/[0.08] bg-[#141519]/95 text-left shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07),0_30px_80px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl"
    >
      <label className="flex items-center gap-2 border-b border-white/[0.08] px-3 py-2.5">
        <Search size={14} className="text-subtle" aria-hidden="true" />
        <span className="sr-only">Search captures and actions</span>
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-listbox"
          aria-activedescendant={entries[active] ? `palette-option-${entries[active].key}` : undefined}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setCursor(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search captures or jump to a page…"
          className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-subtle"
        />
        <kbd className="rounded-md border border-white/[0.08] px-1 font-sans text-[10px] text-subtle">esc</kbd>
      </label>
      <ul id="palette-listbox" role="listbox" aria-label="Results" className="max-h-[260px] overflow-hidden p-1">
        {renderGroup("Captures", captureEntries, 0)}
        {renderGroup("Go to", actions, captureEntries.length)}
        {entries.length === 0 && <li className="px-2 py-3 text-xs text-muted-foreground">No results.</li>}
      </ul>
    </motion.div>
  );
}
