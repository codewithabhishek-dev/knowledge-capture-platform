import { Settings } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";

export default function Page() {
  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="Settings" />
      <EmptyState icon={Settings} title="Coming soon" description="Account settings are not available yet." />
    </div>
  );
}
