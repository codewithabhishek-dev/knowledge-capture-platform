"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderKanban, Library, Plus } from "lucide-react";
import { PageContainer } from "@/components/shared/page-container";
import { Button } from "@/components/ui/button";
import { CaptureEditorDialog } from "@/features/captures/capture-editor-dialog";
import { useCaptureSummary } from "@/features/captures/use-captures";
import { DashboardWelcome } from "@/features/dashboard/dashboard-header";
import { DashboardStats } from "@/features/dashboard/dashboard-stats";
import { startOfTodayIso } from "@/features/dashboard/greeting";
import { HowToUse } from "@/features/dashboard/how-to-use";
import { RecentCaptures } from "@/features/dashboard/recent-captures";
import { WorkspaceOverview } from "@/features/dashboard/workspace-overview";
import { CreateWorkspaceDialog } from "@/features/workspaces/create-workspace-dialog";

// On large screens the page fills the viewport below the 3.5rem header and the two lists scroll
// inside their own sections; with less room (min-h) or on small screens the page scrolls instead.
export function DashboardView() {
  const router = useRouter();
  const [creatingCapture, setCreatingCapture] = useState(false);
  const [creatingWorkspace, setCreatingWorkspace] = useState(false);
  // Same query as the stats and workspace list, so no extra request.
  const summary = useCaptureSummary(startOfTodayIso());

  const actions = (
    <div className="flex flex-wrap gap-2" aria-label="Quick actions" role="group">
      <Button onClick={() => setCreatingCapture(true)}>
        <Plus aria-hidden="true" /> New capture
      </Button>
      <Button asChild variant="outline">
        <Link href="/app/captures">
          <Library aria-hidden="true" /> Browse captures
        </Link>
      </Button>
      <Button asChild variant="outline">
        <Link href="#workspaces">
          <FolderKanban aria-hidden="true" /> Workspaces
        </Link>
      </Button>
    </div>
  );

  return (
    <PageContainer className="max-w-[96rem] space-y-6 xl:flex xl:h-[calc(100svh-3.5rem)] xl:min-h-[40rem] xl:flex-col xl:gap-6 xl:space-y-0">
      <DashboardWelcome actions={actions} />
      <DashboardStats />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:min-h-0 xl:flex-1">
        <RecentCaptures onCreate={() => setCreatingCapture(true)} />
        <div className="scroll-subtle flex min-w-0 flex-col gap-6 xl:min-h-0 xl:overflow-y-auto xl:pr-1">
          <HowToUse hasCaptures={(summary.data?.total ?? 0) > 0} />
          <WorkspaceOverview onCreate={() => setCreatingWorkspace(true)} />
        </div>
      </div>
      <CaptureEditorDialog
        open={creatingCapture}
        onOpenChange={setCreatingCapture}
        onSaved={(capture) => router.push(`/app/captures?capture=${capture.id}`)}
      />
      <CreateWorkspaceDialog open={creatingWorkspace} onOpenChange={setCreatingWorkspace} />
    </PageContainer>
  );
}
