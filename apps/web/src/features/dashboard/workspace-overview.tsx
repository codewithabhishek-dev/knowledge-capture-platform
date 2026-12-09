"use client";

import Link from "next/link";
import { Folder, Plus } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { DashboardSection } from "@/features/dashboard/dashboard-section";
import { Skeleton } from "@/components/ui/skeleton";
import { useCaptureSummary } from "@/features/captures/use-captures";
import { startOfTodayIso } from "@/features/dashboard/greeting";
import { useWorkspaces } from "@/features/workspaces/use-workspaces";
import { workspaceHref } from "@/lib/dashboard-navigation";

export function WorkspaceOverview({ onCreate }: { onCreate: () => void }) {
  const { data: workspaces, isLoading, error, refetch } = useWorkspaces();
  // Same query as the stats row, so this adds no request.
  const summary = useCaptureSummary(startOfTodayIso());
  const counts = new Map(summary.data?.by_workspace.map((c) => [c.workspace_id, c.count]));

  return (
    <DashboardSection
      id="workspaces"
      title="Workspaces"
      className="lg:min-h-36 lg:flex-1"
      action={
        <Button variant="ghost" size="sm" onClick={onCreate}>
          <Plus aria-hidden="true" /> New
        </Button>
      }
    >
      {isLoading ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-10 rounded-md" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="space-y-2 text-sm">
          <p className="text-destructive">{error.message}</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : workspaces?.length ? (
        <ul className="rounded-md border border-border bg-glass-surface p-1">
          {workspaces.map((workspace) => (
            <li key={workspace.id}>
              <Link
                href={workspaceHref(workspace.id)}
                className="flex items-center gap-2 rounded-md px-3 py-2 text-sm outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Folder className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">{workspace.name}</span>
                <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                  {summary.data ? (counts.get(workspace.id) ?? 0) : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={Folder} title="No workspaces yet" description="Create a workspace to group related captures.">
          <Button size="sm" onClick={onCreate}>
            <Plus aria-hidden="true" /> New workspace
          </Button>
        </EmptyState>
      )}
    </DashboardSection>
  );
}
