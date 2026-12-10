import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Globe, Link2, Pencil, StickyNote, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  TAGS,
  WORKSPACES,
  formatDateTime,
  sourceDomain,
  workspaceName,
  type PreviewCapture,
} from "@/components/landing/hero-preview-data";

type DetailTab = "content" | "source" | "details";
const TABS: { key: DetailTab; label: string }[] = [
  { key: "content", label: "Content" },
  { key: "source", label: "Source" },
  { key: "details", label: "Details" },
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
  onDelete: (id: string) => void;
};

export function ShowcaseDetail({ capture, onUpdate, onDelete }: ShowcaseDetailProps) {
  const [tab, setTab] = useState<DetailTab>("content");
  const [copied, setCopied] = useState(false);
  // Edit and delete state is stored as "for which capture", so switching captures resets it
  // without an effect.
  const [editingId, setEditingId] = useState<string>();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string>();
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  if (!capture) {
    return (
      <section className="grid flex-1 place-items-center bg-[#141519] text-xs text-muted-foreground">
        Select a capture to read it.
      </section>
    );
  }

  const editing = editingId === capture.id;
  const confirmingDelete = confirmDeleteId === capture.id;
  const sourceUrl = capture.sourceUrl;

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard access can be blocked; only confirm when the copy really happened.
      return;
    }
    setCopied(true);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 1500);
  }

  function toggleTag(tagId: string) {
    if (!capture) return;
    const tagIds = capture.tagIds.includes(tagId)
      ? capture.tagIds.filter((id) => id !== tagId)
      : [...capture.tagIds, tagId];
    onUpdate(capture.id, { tagIds });
  }

  return (
    <section aria-label="Capture details" className="flex min-w-0 flex-1 flex-col bg-[#141519]">
      <header className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] px-4 text-xs">
        <span className="min-w-0 truncate text-muted-foreground max-sm:hidden">
          {workspaceName(capture.workspaceId)}
        </span>
        {confirmingDelete ? (
          <span role="alert" className="ml-auto flex shrink-0 items-center gap-1.5">
            <span className="text-muted-foreground">Delete this capture?</span>
            <Button size="xs" variant="destructive" onClick={() => onDelete(capture.id)}>
              Delete
            </Button>
            <Button size="xs" variant="ghost" onClick={() => setConfirmDeleteId(undefined)}>
              Cancel
            </Button>
          </span>
        ) : (
          <span className="ml-auto flex shrink-0 items-center gap-1">
            {sourceUrl && (
              <Button size="xs" variant="ghost" onClick={() => copyLink(sourceUrl)} className="text-muted-foreground">
                {copied ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
                <span aria-live="polite" className={cn(!copied && "max-sm:sr-only")}>
                  {copied ? "Copied" : "Copy link"}
                </span>
              </Button>
            )}
            <Button
              size="xs"
              variant="ghost"
              onClick={() => setEditingId(capture.id)}
              disabled={editing}
              className="text-muted-foreground"
            >
              <Pencil aria-hidden="true" />
              <span className="max-sm:sr-only">Edit</span>
            </Button>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => setConfirmDeleteId(capture.id)}
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2 aria-hidden="true" />
              <span className="max-sm:sr-only">Delete</span>
            </Button>
          </span>
        )}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 [scrollbar-width:none]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={`${capture.id}-${editing}`} {...FADE_STATES} className="flex flex-col gap-3">
            {editing ? (
              <EditForm
                capture={capture}
                onCancel={() => setEditingId(undefined)}
                onSave={(patch) => {
                  onUpdate(capture.id, patch);
                  setEditingId(undefined);
                }}
              />
            ) : (
              <>
                <h3 className="text-base font-semibold tracking-[-0.02em]">{capture.title}</h3>
                <div role="group" aria-label="Tags" className="flex flex-wrap gap-1.5">
                  {TAGS.map((tag) => {
                    const on = capture.tagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleTag(tag.id)}
                        className={cn(
                          "rounded-md border px-2 py-0.5 text-xs transition-colors",
                          on
                            ? "border-white/[0.16] bg-[#1e2028] text-foreground"
                            : "border-dashed border-white/[0.1] text-subtle hover:text-foreground",
                        )}
                      >
                        #{tag.name}
                      </button>
                    );
                  })}
                </div>
                <Tabs value={tab} onValueChange={(value) => setTab(value as DetailTab)}>
                  <TabsList aria-label="Capture sections" className="h-auto w-fit gap-0.5 bg-transparent p-0">
                    {TABS.map(({ key, label }) => (
                      <TabsTrigger
                        key={key}
                        value={key}
                        className="h-auto flex-none px-2 py-0.5 text-[11px] font-normal data-active:bg-transparent data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-transparent"
                      >
                        {tab === key && (
                          <motion.span
                            layoutId="hero-tab-pill"
                            className="absolute inset-0 rounded-md border border-white/[0.08] bg-[#1e2028]"
                            transition={{ type: "spring", stiffness: 500, damping: 40 }}
                          />
                        )}
                        <span className="relative">{label}</span>
                      </TabsTrigger>
                    ))}
                  </TabsList>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={tab} {...FADE_STATES}>
                      <TabsContent value={tab} className="text-xs">
                        {tab === "content" && <ContentTab capture={capture} />}
                        {tab === "source" && <SourceTab capture={capture} />}
                        {tab === "details" && <DetailsTab capture={capture} />}
                      </TabsContent>
                    </motion.div>
                  </AnimatePresence>
                </Tabs>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}

function ContentTab({ capture }: { capture: PreviewCapture }) {
  // Plain text, whatever the capture holds, like the real reading pane.
  return <p className="whitespace-pre-wrap text-[13px] leading-5 text-secondary-foreground">{capture.content}</p>;
}

function SourceTab({ capture }: { capture: PreviewCapture }) {
  const domain = sourceDomain(capture.sourceUrl);
  const Icon = domain ? Globe : StickyNote;
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center gap-1.5 text-subtle">
        <Icon size={13} aria-hidden="true" />
        {domain ?? "No source page"}
      </p>
      {capture.sourceUrl && <p className="break-all text-foreground">{capture.sourceUrl}</p>}
      <Badge variant="outline" className="w-fit border-white/[0.12] text-[11px] text-muted-foreground">
        {capture.origin === "extension" ? "Saved with the Chrome extension" : "Created on the website"}
      </Badge>
      <p className="text-muted-foreground">
        {capture.origin === "extension"
          ? "Selected text and page address were saved from the browser into the same library as notes written here."
          : "Written by hand in the web app, so it has no source page."}
      </p>
    </div>
  );
}

function DetailsTab({ capture }: { capture: PreviewCapture }) {
  const rows = [
    ["Workspace", workspaceName(capture.workspaceId)],
    ["Type", capture.sourceUrl ? "Web capture" : "Note"],
    ["Created", formatDateTime(capture.createdAt)],
    ["Updated", formatDateTime(capture.updatedAt)],
  ];
  return (
    <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-2">
      {rows.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-subtle">{term}</dt>
          <dd className="truncate tabular-nums text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

type EditFormProps = {
  capture: PreviewCapture;
  onSave: (patch: Pick<PreviewCapture, "title" | "content" | "workspaceId">) => void;
  onCancel: () => void;
};

function EditForm({ capture, onSave, onCancel }: EditFormProps) {
  const [title, setTitle] = useState(capture.title);
  const [content, setContent] = useState(capture.content);
  const [workspaceId, setWorkspaceId] = useState(capture.workspaceId);
  // Same rule as the real form: title and content are required.
  const invalid = !title.trim() || !content.trim();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (invalid) return;
    onSave({ title: title.trim(), content: content.trim(), workspaceId });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5 text-xs">
      <label className="flex flex-col gap-1 text-subtle">
        Title
        <Input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="h-8 border-white/[0.08] bg-[#0f1013] text-xs text-foreground md:text-xs"
        />
      </label>
      <label className="flex flex-col gap-1 text-subtle">
        Content
        <Textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          className="max-h-40 min-h-20 border-white/[0.08] bg-[#0f1013] text-xs text-foreground md:text-xs"
        />
      </label>
      <div role="radiogroup" aria-label="Workspace" className="flex flex-wrap gap-1.5">
        {WORKSPACES.map((workspace) => (
          <button
            key={workspace.id}
            type="button"
            role="radio"
            aria-checked={workspaceId === workspace.id}
            onClick={() => setWorkspaceId(workspace.id)}
            className={cn(
              "rounded-md border px-2 py-0.5 transition-colors",
              workspaceId === workspace.id
                ? "border-white/[0.16] bg-[#1e2028] text-foreground"
                : "border-dashed border-white/[0.1] text-subtle hover:text-foreground",
            )}
          >
            {workspace.name}
          </button>
        ))}
      </div>
      <div className="flex gap-1.5">
        <Button type="submit" size="xs" disabled={invalid}>
          Save changes
        </Button>
        <Button type="button" size="xs" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
