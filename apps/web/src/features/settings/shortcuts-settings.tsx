import { Fragment } from "react";
import { Kbd } from "@/components/layout/kbd";
import { SettingsGroup, SettingsRow, SettingsRows } from "@/features/settings/settings-layout";

// Each shortcut lists its Windows/Linux and macOS key combinations.
const GROUPS: { title: string; shortcuts: { action: string; combos: string[][] }[] }[] = [
  {
    title: "General",
    shortcuts: [
      {
        action: "Open search",
        combos: [
          ["Ctrl", "K"],
          ["⌘", "K"],
        ],
      },
      {
        action: "Toggle sidebar",
        combos: [
          ["Ctrl", "B"],
          ["⌘", "B"],
        ],
      },
    ],
  },
];

export function ShortcutsSettings() {
  return (
    <div className="grid max-w-xl gap-8">
      {GROUPS.map(({ title, shortcuts }) => (
        <SettingsGroup key={title} title={title}>
          <SettingsRows>
            {shortcuts.map(({ action, combos }) => (
              <SettingsRow key={action} title={action}>
                {combos.map((keys, index) => (
                  <Fragment key={keys.join("+")}>
                    {index > 0 && <span className="text-xs text-muted-foreground">or</span>}
                    <span className="flex items-center gap-1">
                      {keys.map((key) => (
                        <Kbd key={key} className="min-w-6 px-1.5 py-1 text-center text-xs">
                          {key}
                        </Kbd>
                      ))}
                    </span>
                  </Fragment>
                ))}
              </SettingsRow>
            ))}
          </SettingsRows>
        </SettingsGroup>
      ))}
    </div>
  );
}
