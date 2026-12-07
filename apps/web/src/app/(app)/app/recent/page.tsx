import { Clock } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";

export default function Page() {
  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="Recently Viewed" />
      <EmptyState icon={Clock} title="Coming soon" description="Recently viewed captures are not available yet." />
    </div>
  );
}
