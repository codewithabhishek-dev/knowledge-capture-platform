import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { StatusIcon } from "@/components/landing/showcase-icons";
import { FILTERS, type FilterKey, type PreviewCapture } from "@/components/landing/hero-preview-data";

type ShowcaseListProps = {
  title: string;
  captures: PreviewCapture[];
  filter: FilterKey;
  onFilterChange: (filter: FilterKey) => void;
  selectedId: string | undefined;
  onSelect: (id: string) => void;
};

export function ShowcaseList({ title, captures, filter, onFilterChange, selectedId, onSelect }: ShowcaseListProps) {
  return (
    <section
      aria-label={`${title} captures`}
      className="flex w-[250px] shrink-0 flex-col border-r border-white/[0.08] bg-[#141519] max-sm:w-[42%] lg:w-[310px]"
    >
      <header className="flex h-10 items-center gap-2 border-b border-white/[0.08] px-3">
        <h3 className="text-xs font-medium">{title}</h3>
        <span className="text-[11px] tabular-nums text-subtle">{captures.length}</span>
      </header>
      <div role="group" aria-label="Filter captures" className="flex gap-0.5 border-b border-white/[0.08] px-1.5 py-1.5 sm:gap-1 sm:px-2">
        {FILTERS.map(({ key, label }) => {
          const active = filter === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onFilterChange(key)}
              aria-pressed={active}
              className={cn(
                "relative rounded-md px-1.5 py-0.5 text-[11px] transition-colors sm:px-2",
                active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {active && (
                <motion.span
                  layoutId="hero-filter-pill"
                  className="absolute inset-0 rounded-md border border-white/[0.08] bg-[#1e2028]"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                />
              )}
              <span className="relative">{label}</span>
            </button>
          );
        })}
      </div>
      {captures.length === 0 ? (
        <p className="p-4 text-xs text-muted-foreground">No captures match this view yet.</p>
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
                    "flex w-full flex-col gap-0.5 rounded-md border px-2 py-1.5 text-left transition-colors",
                    active
                      ? "border-white/[0.08] bg-[#1e2028] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07)]"
                      : "border-transparent hover:bg-[#191b20]",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <StatusIcon status={capture.status} />
                    <span className="font-mono text-[11px] tabular-nums text-subtle">{capture.id}</span>
                    <span className="ml-auto flex items-center gap-1.5 text-[11px] tabular-nums text-subtle">
                      {capture.unread && <span className="size-1.5 rounded-full bg-[#7877c6]" aria-label="Unread" />}
                      {capture.savedAt}
                    </span>
                  </span>
                  <span className="line-clamp-2 pl-[22px] text-[13px] text-foreground sm:truncate">{capture.title}</span>
                  <span className="truncate pl-[22px] text-[11px] text-subtle max-sm:hidden">{capture.excerpt}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
