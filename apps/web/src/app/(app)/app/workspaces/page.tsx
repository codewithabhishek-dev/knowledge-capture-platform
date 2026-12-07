import { FolderKanban } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";

export default function Page() {
  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="Workspaces" />
      <EmptyState icon={FolderKanban} title="Coming soon" description="Workspace management is not available yet." />
    </div>
  );
}
