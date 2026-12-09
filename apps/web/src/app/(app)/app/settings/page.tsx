import { Suspense } from "react";
import { PageContainer } from "@/components/shared/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { SettingsContent } from "@/features/settings/settings-content";

export const instant = false;

export default function Page() {
  return (
    <PageContainer>
      <PageHeader title="Settings" description="Manage your account and application preferences." />
      {/* SettingsContent reads the URL search params, which needs a Suspense boundary. */}
      <Suspense fallback={null}>
        <SettingsContent />
      </Suspense>
    </PageContainer>
  );
}
