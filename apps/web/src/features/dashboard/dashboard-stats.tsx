"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCaptureSummary } from "@/features/captures/use-captures";
import { startOfTodayIso } from "@/features/dashboard/greeting";
import { useTags } from "@/features/tags/use-tags";
import { useWorkspaces } from "@/features/workspaces/use-workspaces";

interface Stat {
  label: string;
  href: string;
  value: string | undefined;
}

// The tag list is one page of at most 100 (see useTags), so a full page is shown as "100+".
const TAG_PAGE_LIMIT = 100;

export function DashboardStats() {
  const summary = useCaptureSummary(startOfTodayIso());
  const workspaces = useWorkspaces();
  const tags = useTags();

  const stats: Stat[] = [
    { label: "Captures", href: "/app/captures", value: summary.data?.total.toString() },
    { label: "Workspaces", href: "#workspaces", value: workspaces.data?.length.toString() },
    {
      label: "Tags",
      href: "/app/tags",
      value: tags.data && `${tags.data.length}${tags.data.length >= TAG_PAGE_LIMIT ? "+" : ""}`,
    },
    { label: "Captured today", href: "/app/captures", value: summary.data?.created_since.toString() },
  ];
  const error = summary.error ?? workspaces.error ?? tags.error;

  if (error) {
    return (
      <div role="alert" className="space-y-2 text-sm">
        <p className="text-destructive">{error.message}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void summary.refetch();
            void workspaces.refetch();
            void tags.refetch();
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Overview">
      {stats.map(({ label, href, value }) => (
        <Link
          key={label}
          href={href}
          className="rounded-md border border-border bg-glass-surface px-4 py-3 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums">
            {value ?? <Skeleton className="h-8 w-10" aria-label="Loading" />}
          </dd>
        </Link>
      ))}
    </dl>
  );
}
