"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Kbd } from "@/components/layout/kbd";
import { AccountSettings } from "@/features/settings/account-settings";
import { ExtensionSettings } from "@/features/settings/extension-settings";
import { WorkspaceSettings } from "@/features/settings/workspace-settings";
import { AppearanceSettings } from "@/features/settings/appearance-settings";

interface Section {
  id: string;
  label: string;
  description: string;
}

const SECTIONS: Section[] = [
  { id: "appearance", label: "Appearance", description: "Choose how the application looks." },
  { id: "account", label: "Account", description: "Your profile and sign-in details." },
  { id: "workspaces", label: "Workspaces", description: "Rename your workspaces and edit their descriptions." },
  { id: "extension", label: "Extension", description: "Capture from any page with the browser extension." },
  { id: "shortcuts", label: "Keyboard shortcuts", description: "Keyboard shortcuts available in the application." },
];

const DEFAULT_SECTION = "appearance";

function ShortcutsSettings() {
  const rows = [
    ["Open search", "Ctrl K / ⌘K"],
    ["Toggle sidebar", "Ctrl B / ⌘B"],
  ];
  return (
    <dl className="max-w-md divide-y divide-border rounded-md border border-border bg-glass-field text-sm">
      {rows.map(([action, keys]) => (
        <div key={action} className="flex items-center justify-between px-4 py-2.5">
          <dt className="text-foreground">{action}</dt>
          <dd>
            <Kbd>{keys}</Kbd>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function SettingsContent() {
  const searchParams = useSearchParams();
  // The section lives in the URL (?section=) so it can be linked to and survives reloads, but the
  // tab state is local so a click switches at once instead of waiting for a navigation.
  const requested = searchParams.get("section");
  const [section, setSection] = useState(SECTIONS.find((s) => s.id === requested)?.id ?? DEFAULT_SECTION);

  function selectSection(next: string) {
    setSection(next);
    // Next.js syncs history.replaceState with its router, so useSearchParams follows.
    window.history.replaceState(null, "", `?section=${next}`);
  }

  return (
    <Tabs
      value={section}
      onValueChange={selectSection}
      orientation="vertical"
      className="flex-col items-stretch gap-4 md:flex-row md:items-start md:gap-6"
    >
      <TabsList
        aria-label="Settings sections"
        className="h-auto w-full flex-row flex-wrap justify-start gap-1 rounded-md border border-glass-border bg-glass-surface p-1.5 shadow-glass backdrop-blur-xl md:sticky md:top-0 md:w-56 md:flex-col md:items-stretch"
      >
        {SECTIONS.map(({ id, label }) => (
          <TabsTrigger
            key={id}
            value={id}
            className="h-8 flex-none justify-start px-3 text-muted-foreground data-active:border-transparent data-active:bg-accent data-active:text-foreground data-active:shadow-none dark:text-muted-foreground dark:data-active:border-transparent dark:data-active:bg-accent dark:data-active:text-foreground md:w-full"
          >
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="min-w-0 flex-1">
        {SECTIONS.map(({ id, label, description }) => (
          <TabsContent key={id} value={id}>
            <Card>
              <CardHeader className="border-b border-border">
                <CardTitle className="text-base">{label}</CardTitle>
                <CardDescription>{description}</CardDescription>
              </CardHeader>
              <CardContent>
                {id === "appearance" ? (
                  <AppearanceSettings />
                ) : id === "shortcuts" ? (
                  <ShortcutsSettings />
                ) : id === "account" ? (
                  <AccountSettings />
                ) : id === "workspaces" ? (
                  <WorkspaceSettings />
                ) : (
                  <ExtensionSettings />
                )}
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </div>
    </Tabs>
  );
}
