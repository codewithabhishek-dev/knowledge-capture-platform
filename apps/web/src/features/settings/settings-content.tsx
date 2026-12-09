"use client";

import { useState, type ComponentType } from "react";
import { useSearchParams } from "next/navigation";
import { Keyboard, Layers, Palette, Puzzle, UserRound, type LucideIcon } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AccountSettings } from "@/features/settings/account-settings";
import { AppearanceSettings } from "@/features/settings/appearance-settings";
import { ExtensionSettings } from "@/features/settings/extension-settings";
import { ShortcutsSettings } from "@/features/settings/shortcuts-settings";
import { WorkspaceSettings } from "@/features/settings/workspace-settings";

interface Section {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  Component: ComponentType;
  /** The section draws its own header, so the generic title block is skipped. */
  ownHeader?: boolean;
}

const SECTIONS: Section[] = [
  { id: "appearance", label: "Appearance", description: "Choose how the application looks.", icon: Palette, Component: AppearanceSettings },
  { id: "account", label: "Account", description: "Your profile and sign-in details.", icon: UserRound, Component: AccountSettings, ownHeader: true },
  { id: "workspaces", label: "Workspaces", description: "Rename your workspaces and edit their descriptions.", icon: Layers, Component: WorkspaceSettings },
  { id: "extension", label: "Extension", description: "Capture from any page with the browser extension.", icon: Puzzle, Component: ExtensionSettings },
  { id: "shortcuts", label: "Keyboard shortcuts", description: "Keyboard shortcuts available in the application.", icon: Keyboard, Component: ShortcutsSettings },
];

const DEFAULT_SECTION = "appearance";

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
      className="flex-col items-stretch gap-4 md:flex-row md:items-start md:gap-8"
    >
      {/* A scrolling strip on small screens, a plain list beside the content from md up. */}
      <TabsList
        aria-label="Settings sections"
        className="-mx-4 h-auto w-auto max-md:flex-row! justify-start gap-1 overflow-x-auto bg-transparent p-0 px-4 md:sticky md:top-6 md:mx-0 md:w-52 md:shrink-0 md:flex-col md:items-stretch md:overflow-visible md:px-0"
      >
        {SECTIONS.map(({ id, label, icon: Icon }) => (
          <TabsTrigger
            key={id}
            value={id}
            className="h-10 flex-none justify-start gap-2.5 px-3 text-muted-foreground hover:bg-accent/60 data-active:border-transparent data-active:bg-accent data-active:text-foreground data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-accent max-md:w-auto! md:h-9 md:w-full"
          >
            <Icon aria-hidden="true" />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="min-w-0 flex-1">
        {SECTIONS.map(({ id, label, description, Component, ownHeader }) => (
          <TabsContent key={id} value={id} className="rounded-md border border-glass-border bg-glass-surface shadow-glass backdrop-blur-xl">
            {ownHeader ? (
              <Component />
            ) : (
              <>
                <header className="border-b border-border px-5 py-4 md:px-6">
                  <h2 className="text-base font-semibold tracking-tight">{label}</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
                </header>
                <div className="p-5 md:p-6">
                  <Component />
                </div>
              </>
            )}
          </TabsContent>
        ))}
      </div>
    </Tabs>
  );
}
