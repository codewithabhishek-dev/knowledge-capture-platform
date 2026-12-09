import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, CheckCircle2, Circle, Link2, Send, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, PriorityIcon, StatusIcon } from "@/components/landing/showcase-icons";
import {
  LABELS,
  MEMBERS,
  PRIORITY_ORDER,
  STATUS_LABEL,
  STATUS_ORDER,
  cycle,
  type ChecklistItem,
  type PreviewCapture,
} from "@/components/landing/hero-preview-data";

type DetailTab = "overview" | "details" | "activity";
const TABS: { key: DetailTab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "details", label: "Details" },
  { key: "activity", label: "Activity" },
];

// Short fades keep tab and item switches feeling instant.
const FADE = { duration: 0.16, ease: "easeOut" } as const;
const FADE_STATES = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: FADE,
};

type ShowcaseDetailProps = {
  capture: PreviewCapture | undefined;
  onUpdate: (id: string, patch: Partial<PreviewCapture>) => void;
};

export function ShowcaseDetail({ capture, onUpdate }: ShowcaseDetailProps) {
  const [tab, setTab] = useState<DetailTab>("overview");
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState("");
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  if (!capture) {
    return (
      <section className="grid flex-1 place-items-center bg-[#141519] text-xs text-muted-foreground">
        Select a capture to see its details.
      </section>
    );
  }

  async function copyLink(source: string) {
    try {
      await navigator.clipboard.writeText(`https://${source}`);
    } catch {
      // Clipboard access can be blocked; only confirm when the copy really happened.
      return;
    }
    setCopied(true);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 1500);
  }

  function addComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !capture) return;
    const entry = { id: `comment-${Date.now()}`, who: "You", kind: "comment", text, when: "Just now" } as const;
    onUpdate(capture.id, { activity: [entry, ...capture.activity] });
    setDraft("");
    setTab("activity");
  }

  return (
    <section aria-label="Capture details" className="flex min-w-0 flex-1 flex-col bg-[#141519]">
      <header className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] px-4 text-xs">
        <span className="flex min-w-0 items-center gap-1.5 truncate text-muted-foreground">
          <span className="max-sm:hidden">{capture.workspace}</span>
          <span className="text-subtle max-sm:hidden">/</span>
          <span className="font-mono tabular-nums text-foreground">{capture.id}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => copyLink(capture.source)}
            className="flex items-center gap-1 rounded-md px-1.5 py-1 text-muted-foreground transition-colors hover:bg-[#191b20] hover:text-foreground"
          >
            {copied ? <Check size={13} aria-hidden="true" /> : <Link2 size={13} aria-hidden="true" />}
            <span aria-live="polite" className={cn(!copied && "max-sm:sr-only")}>
              {copied ? "Copied" : "Copy link"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onUpdate(capture.id, { starred: !capture.starred })}
            aria-pressed={capture.starred}
            aria-label={capture.starred ? "Remove from starred" : "Add to starred"}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-[#191b20] hover:text-foreground"
          >
            <Star
              size={13}
              aria-hidden="true"
              className={cn(capture.starred && "fill-amber-300 text-amber-300")}
            />
          </button>
        </span>
      </header>
      <div role="tablist" aria-label="Capture view" className="flex shrink-0 gap-0.5 overflow-x-auto border-b border-white/[0.08] px-2 py-1.5 [scrollbar-width:none] sm:gap-1 sm:px-3">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              "relative shrink-0 rounded-md px-1.5 py-0.5 text-[11px] transition-colors sm:px-2",
              tab === key ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab === key && (
              <motion.span
                layoutId="hero-tab-pill"
                className="absolute inset-0 rounded-md border border-white/[0.08] bg-[#1e2028]"
                transition={{ type: "spring", stiffness: 500, damping: 40 }}
              />
            )}
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 [scrollbar-width:none]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={capture.id} {...FADE_STATES} className="flex flex-col gap-4">
            <h3 className="text-base font-semibold tracking-[-0.02em]">{capture.title}</h3>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={tab} role="tabpanel" aria-label={TABS.find((t) => t.key === tab)?.label} {...FADE_STATES}>
                {tab === "overview" && <OverviewTab capture={capture} onUpdate={onUpdate} />}
                {tab === "details" && <DetailsTab capture={capture} />}
                {tab === "activity" && <ActivityTab capture={capture} />}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </AnimatePresence>
      </div>
      <form onSubmit={addComment} className="shrink-0 border-t border-white/[0.08] p-2">
        <label className="flex items-center gap-2 rounded-md border border-white/[0.08] bg-[#0f1013] px-2 py-1.5 focus-within:border-white/20">
          <span className="sr-only">Add a quick comment</span>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Add a quick comment…"
            className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-subtle"
          />
          <Send size={12} className="text-subtle" aria-hidden="true" />
        </label>
      </form>
    </section>
  );
}

function OverviewTab({ capture, onUpdate }: ShowcaseDetailProps & { capture: PreviewCapture }) {
  const toggleItem = (item: ChecklistItem) =>
    onUpdate(capture.id, {
      checklist: capture.checklist.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c)),
    });
  const toggleLabel = (label: string) =>
    onUpdate(capture.id, {
      labels: capture.labels.includes(label)
        ? capture.labels.filter((l) => l !== label)
        : [...capture.labels, label],
    });
  const doneCount = capture.checklist.filter((c) => c.done).length;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <blockquote className="border-l-2 border-[#7877c6]/60 pl-3 text-[13px] leading-5 text-secondary-foreground">
          {capture.excerpt}
        </blockquote>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-subtle">
          <Link2 size={12} aria-hidden="true" />
          {capture.source}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5 text-xs">
        <PropertyButton
          label={`Status: ${STATUS_LABEL[capture.status]}. Click to change.`}
          onClick={() => onUpdate(capture.id, { status: cycle(STATUS_ORDER, capture.status) })}
        >
          <StatusIcon status={capture.status} size={13} />
          {STATUS_LABEL[capture.status]}
        </PropertyButton>
        <PropertyButton
          label={`Priority: ${capture.priority}. Click to change.`}
          onClick={() => onUpdate(capture.id, { priority: cycle(PRIORITY_ORDER, capture.priority) })}
        >
          <PriorityIcon priority={capture.priority} />
          {capture.priority}
        </PropertyButton>
        <PropertyButton
          label={`Assignee: ${capture.assignee}. Click to change.`}
          onClick={() =>
            onUpdate(capture.id, { assignee: cycle(MEMBERS.map((m) => m.name), capture.assignee) })
          }
        >
          <Avatar name={capture.assignee} />
          {capture.assignee}
        </PropertyButton>
      </div>
      <div role="group" aria-label="Labels" className="flex flex-wrap gap-1.5 text-xs">
        {LABELS.map((label) => {
          const on = capture.labels.includes(label);
          return (
            <button
              key={label}
              type="button"
              aria-pressed={on}
              onClick={() => toggleLabel(label)}
              className={cn(
                "rounded-md border px-2 py-0.5 transition-colors",
                on
                  ? "border-white/[0.16] bg-[#1e2028] text-foreground"
                  : "border-dashed border-white/[0.1] text-subtle hover:text-foreground",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
      <div>
        <h4 className="mb-2 flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.14em] text-subtle">
          Sub-items
          <span className="tabular-nums normal-case tracking-normal">
            {doneCount}/{capture.checklist.length}
          </span>
        </h4>
        <ul className="flex flex-col gap-1">
          {capture.checklist.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={item.done}
                onClick={() => toggleItem(item)}
                className="flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left text-xs transition-colors hover:bg-[#191b20]"
              >
                {item.done ? (
                  <CheckCircle2 size={13} className="shrink-0 text-primary" aria-hidden="true" />
                ) : (
                  <Circle size={13} className="shrink-0 text-subtle" aria-hidden="true" />
                )}
                <span className={cn("relative transition-colors", item.done ? "text-subtle" : "text-muted-foreground")}>
                  {item.text}
                  <motion.span
                    aria-hidden="true"
                    initial={false}
                    animate={{ scaleX: item.done ? 1 : 0 }}
                    transition={FADE}
                    className="absolute left-0 top-1/2 h-px w-full origin-left bg-subtle"
                  />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function PropertyButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#191b20] px-2 py-1 transition-colors hover:border-white/20 hover:bg-[#1e2028]"
    >
      {children}
    </button>
  );
}

function DetailsTab({ capture }: { capture: PreviewCapture }) {
  const rows = [
    ["ID", capture.id],
    ["Source", capture.source],
    ["Workspace", capture.workspace],
    ["Saved", `${capture.savedAt} ago`],
    ["Captured with", "Browser extension"],
  ];
  return (
    <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-2 text-xs">
      {rows.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-subtle">{term}</dt>
          <dd className="truncate tabular-nums text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ActivityTab({ capture }: { capture: PreviewCapture }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {capture.activity.map((entry) => (
        <li key={entry.id} className="flex items-start gap-2 text-xs text-muted-foreground">
          <Avatar name={entry.who} className="mt-0.5 size-5 text-[10px]" />
          <span className="min-w-0 flex-1">
            <span className="text-foreground">{entry.who}</span>{" "}
            {entry.kind === "comment" ? (
              <span className="mt-0.5 block text-secondary-foreground">{entry.text}</span>
            ) : (
              entry.text
            )}
          </span>
          <span className="shrink-0 tabular-nums text-subtle">{entry.when}</span>
        </li>
      ))}
    </ul>
  );
}
