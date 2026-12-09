"use client";

import Link from "next/link";
import { ArrowRight, Library, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardSection } from "@/features/dashboard/dashboard-section";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { CaptureListItem } from "@/features/captures/capture-list-item";
import { EMPTY_FILTERS } from "@/features/captures/capture-query";
import { useCaptures } from "@/features/captures/use-captures";
import { useWorkspaces } from "@/features/workspaces/use-workspaces";

// Shows the whole first page of the default (newest first) library list (25), which the section
// scrolls. It reuses that list, so it shares its cache and refresh with
// /app/captures; extension and website captures are the same rows.
export function RecentCaptures({ onCreate }: { onCreate: () => void }) {
  const { data: captures, isLoading, error, refetch } = useCaptures(EMPTY_FILTERS);
  const { data: workspaces = [] } = useWorkspaces();
  const workspaceNames = new Map(workspaces.map((w) => [w.id, w.name]));

  return (
    <DashboardSection
      id="recent"
      title="Recent captures"
      className="lg:h-full"
      action={
        <Button asChild variant="ghost" size="sm">
          <Link href="/app/captures">
            View all <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      }
    >
      {isLoading ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-20 rounded-md" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="space-y-2 text-sm">
          <p className="text-destructive">{error.message}</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : captures?.length ? (
        <ul className="rounded-md border border-border bg-glass-surface p-1">
          {captures.map((capture) => (
            <CaptureListItem
              key={capture.id}
              capture={capture}
              workspaceName={workspaceNames.get(capture.workspace_id)}
              selected={false}
              href={`/app/captures?capture=${capture.id}`}
            />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Library}
          title="No captures yet"
          description="Select text on any page and right-click to save it with the extension, or write a note here."
        >
          <Button size="sm" onClick={onCreate}>
            <Plus aria-hidden="true" /> New capture
          </Button>
        </EmptyState>
      )}
    </DashboardSection>
  );
}
