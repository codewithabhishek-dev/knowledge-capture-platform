import { Library } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";

export default function Page() {
  return (
    <div className="space-y-6 p-4 md:p-6">
      <PageHeader title="All Captures" />
      <EmptyState icon={Library} title="Coming soon" description="Captured content will appear here once saving from the browser extension is available." />
    </div>
  );
}
