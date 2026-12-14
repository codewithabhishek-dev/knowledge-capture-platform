"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Folder, Hash, type LucideIcon } from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useCaptureSearch } from "@/features/captures/use-capture-search";
import { useTags } from "@/features/tags/use-tags";
import { useWorkspaces } from "@/features/workspaces/use-workspaces";
import { dashboardNavItems, tagHref, workspaceHref } from "@/lib/dashboard-navigation";

interface CommandSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface Target {
  key: string;
  label: string;
  hint?: string;
  href: string;
  icon: LucideIcon;
}

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

function matches(label: string, query: string): boolean {
  return label.toLowerCase().includes(query.toLowerCase());
}

// Search palette: full-text capture search via the backend, plus quick jumps to pages,
// workspaces and tags (already cached, so filtered locally).
export function CommandSearch({ open, onOpenChange }: CommandSearchProps) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const search = useCaptureSearch(open ? input : "");
  const { data: workspaces } = useWorkspaces();
  const { data: tags } = useTags();
  const typed = input.trim();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      // Leave Ctrl/Cmd+K alone inside form fields and editors (it can mean "insert link").
      if (!open && isEditableTarget(event.target)) return;
      event.preventDefault();
      onOpenChange(!open);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  function handleOpenChange(next: boolean) {
    if (!next) setInput("");
    onOpenChange(next);
  }

  function go(href: string) {
    handleOpenChange(false);
    router.push(href);
  }

  const pages: Target[] = dashboardNavItems
    .filter((item) => !typed || matches(item.title, typed))
    .map((item) => ({ key: item.href, label: item.title, href: item.href, icon: item.icon }));
  const workspaceTargets: Target[] = (workspaces ?? [])
    .filter((w) => !typed || matches(w.name, typed))
    .map((w) => ({ key: w.id, label: w.name, href: workspaceHref(w.id), icon: Folder }));
  const tagTargets: Target[] = (tags ?? [])
    .filter((t) => !typed || matches(t.name, typed))
    .map((t) => ({ key: t.id, label: t.name, href: tagHref(t.id), icon: Hash }));
  const captureTargets: Target[] = (typed ? (search.data ?? []) : []).map((c) => ({
    key: c.id,
    label: c.title || c.source_title || "Untitled capture",
    hint: c.source_domain ?? undefined,
    // The captures page does not render a single capture yet; the id is carried in the URL for it.
    href: `/app/captures?capture=${encodeURIComponent(c.id)}`,
    icon: FileText,
  }));

  const groups: [string, Target[]][] = [
    ["Captures", captureTargets],
    ["Pages", pages],
    ["Workspaces", workspaceTargets],
    ["Tags", tagTargets],
  ];
  const hasResults = groups.some(([, targets]) => targets.length > 0);

  let status: { text: string; alert?: boolean } | null = null;
  if (search.error && typed) status = { text: search.error.message, alert: true };
  else if (typed && search.isSearching) status = { text: "Searching..." };
  else if (!hasResults) status = { text: "No results found." };

  return (
    <CommandDialog
      open={open}
      onOpenChange={handleOpenChange}
      // Near the top on phones so the results are not pushed under the bottom edge or keyboard;
      // from sm up it keeps the dialog's usual position (one third down).
      className="top-[6dvh] sm:top-1/3 sm:max-w-xl"
      title="Search"
      description="Search your captures, or jump to a page, workspace or tag."
    >
      {/* shouldFilter off: capture results come ranked from the server, not filtered here. */}
      <Command shouldFilter={false}>
        <CommandInput
          value={input}
          onValueChange={setInput}
          placeholder="Search captures, or jump to..."
        />
        {/* The list never grows past the visible screen (dvh follows mobile browser bars). */}
        <CommandList className="max-h-[calc(100dvh-8rem)] sm:max-h-72">
          {status && (
            <p
              role={status.alert ? "alert" : "status"}
              className={`px-3 py-6 text-center text-sm ${status.alert ? "text-destructive" : "text-muted-foreground"}`}
            >
              {status.text}
            </p>
          )}
          {groups.map(([heading, targets]) =>
            targets.length === 0 ? null : (
              <CommandGroup key={heading} heading={heading}>
                {targets.map(({ key, label, hint, href, icon: Icon }) => (
                  <CommandItem key={key} value={`${heading}-${key}`} onSelect={() => go(href)}>
                    <Icon aria-hidden="true" />
                    <span className="truncate">{label}</span>
                    {hint && <span className="ml-auto truncate text-xs text-muted-foreground">{hint}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            ),
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
