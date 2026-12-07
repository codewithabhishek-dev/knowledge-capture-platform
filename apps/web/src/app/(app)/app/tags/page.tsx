import { Tags } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";

export default function Page() {
  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="Tags" />
      <EmptyState icon={Tags} title="Coming soon" description="Tags are not available yet." />
    </div>
  );
}
