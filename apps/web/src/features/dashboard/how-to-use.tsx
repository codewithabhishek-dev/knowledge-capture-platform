"use client";

import Link from "next/link";
import { ChevronDown, Puzzle, Search, Tags } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { EXTENSION_CONNECTED_FLAG } from "@/features/extension/connection-flag";
import { useLocalFlag } from "@/hooks/use-local-flag";
import { cn } from "@/lib/utils";

const COLLAPSED_FLAG = "kcp:how-to-collapsed";

interface Step {
  title: string;
  icon: LucideIcon;
  body: string;
}

const STEPS: Step[] = [
  {
    title: "Capture",
    icon: Puzzle,
    body: "Select text on a webpage, right-click and choose “Save to Knowledge Capture” to open a review window.",
  },
  {
    title: "Organize",
    icon: Tags,
    body: "Pick a workspace, add tags and press Save.",
  },
  {
    title: "Find later",
    icon: Search,
    body: "Search your library, or browse by workspace and tag.",
  },
];

interface HowToUseProps {
  /** True once the user has saved something, which is when the guide stops needing to be open. */
  hasCaptures: boolean;
}

// Open for new users; collapses by default once they have captures or the extension is connected.
// The choice is remembered in this browser only; there is no onboarding state on the server.
export function HowToUse({ hasCaptures }: HowToUseProps) {
  const [connected] = useLocalFlag(EXTENSION_CONNECTED_FLAG);
  const [collapsed, setCollapsed] = useLocalFlag(COLLAPSED_FLAG);
  const [expanded, setExpanded] = useLocalFlag("kcp:how-to-expanded");
  const open = expanded || (!collapsed && !(hasCaptures && connected));

  function toggle(next: boolean) {
    setExpanded(next);
    setCollapsed(!next);
  }

  return (
    <Collapsible open={open} onOpenChange={toggle} className="shrink-0 rounded-md border border-border bg-glass-surface">
      <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 rounded-md px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span>
          <span className="block text-base font-semibold">How to use KCP</span>
          <span className="block text-sm text-muted-foreground">
            Capture useful knowledge from anywhere and keep it organized.
          </span>
        </span>
        <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 border-t border-border px-4 py-3">
        <ol className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
          {STEPS.map(({ title, icon: Icon, body }, index) => (
            <li key={title} className="flex gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-glass-field">
                <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <h3 className="text-sm font-medium">
                  Step {index + 1} — {title}
                </h3>
                <p className="text-sm text-muted-foreground">{body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="text-xs text-muted-foreground">
          Prefer typing? <span className="font-medium text-foreground">New capture</span> saves to the same library.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {connected ? (
            <span role="status" className="text-sm text-muted-foreground">
              Extension connected on this browser.
            </span>
          ) : (
            <Button asChild size="sm">
              <Link href="/app/settings?section=extension">Connect the extension</Link>
            </Button>
          )}
          <Button asChild size="sm" variant="outline">
            <Link href="/app/captures">Open library</Link>
          </Button>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
