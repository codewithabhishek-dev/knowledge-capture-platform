"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Check, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SettingsGroup } from "@/features/settings/settings-layout";

type ThemeValue = "light" | "dark" | "system";

const OPTIONS: { value: ThemeValue; label: string; hint: string; icon: LucideIcon }[] = [
  { value: "light", label: "Light", hint: "Bright surfaces", icon: Sun },
  { value: "dark", label: "Dark", hint: "Low-light surfaces", icon: Moon },
  { value: "system", label: "System", hint: "Match your device", icon: Monitor },
];

// The previews draw each theme's own colours on purpose, so they look the same in either theme.
const PREVIEW_COLORS = {
  light: { page: "#f4f4f5", bar: "#ffffff", line: "#d4d4d8" },
  dark: { page: "#18181b", bar: "#27272a", line: "#52525b" },
} as const;

function MiniWindow({ page, bar, line }: { page: string; bar: string; line: string }) {
  return (
    <span className="flex h-full w-full" style={{ backgroundColor: page }}>
      <span className="w-1/4 border-r" style={{ backgroundColor: bar, borderColor: line }} />
      <span className="flex flex-1 flex-col gap-1.5 p-2">
        <span className="h-1.5 w-2/3 rounded-sm" style={{ backgroundColor: line }} />
        <span className="h-1.5 w-full rounded-sm" style={{ backgroundColor: bar }} />
        <span className="h-1.5 w-5/6 rounded-sm" style={{ backgroundColor: bar }} />
      </span>
    </span>
  );
}

function ThemePreview({ value }: { value: ThemeValue }) {
  if (value !== "system") return <MiniWindow {...PREVIEW_COLORS[value]} />;
  // System: the light preview on the left half, the dark preview on the right half.
  return (
    <span className="flex h-full w-full">
      <span className="w-1/2 overflow-hidden">
        <MiniWindow {...PREVIEW_COLORS.light} />
      </span>
      <span className="w-1/2 overflow-hidden">
        <span className="block h-full w-[200%] -translate-x-1/2">
          <MiniWindow {...PREVIEW_COLORS.dark} />
        </span>
      </span>
    </span>
  );
}

// The stored theme is only known in the browser; render a neutral state until then so
// server and first client render match.
const subscribeNothing = () => () => {};

export function AppearanceSettings() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);

  return (
    <SettingsGroup title="Theme" description="Choose how the application looks on this device.">
      <RadioGroup
        value={mounted ? theme : undefined}
        onValueChange={setTheme}
        aria-label="Theme"
        className="grid gap-3 sm:grid-cols-3"
      >
        {OPTIONS.map(({ value, label, hint, icon: Icon }) => (
          <Label
            key={value}
            htmlFor={`theme-${value}`}
            className="group/theme relative flex cursor-pointer flex-col gap-3 rounded-md border border-border bg-glass-field p-2.5 text-sm transition-colors duration-150 hover:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring has-data-checked:border-foreground/50 has-data-checked:bg-accent"
          >
            <RadioGroupItem value={value} id={`theme-${value}`} className="absolute size-px opacity-0" />
            <span className="block h-16 w-full overflow-hidden rounded-sm border border-border">
              <ThemePreview value={value} />
            </span>
            <span className="flex w-full items-start justify-between gap-2 px-0.5">
              <span className="grid gap-0.5">
                <span className="flex items-center gap-1.5 font-medium">
                  <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                  {label}
                </span>
                <span className="text-xs font-normal text-muted-foreground">{hint}</span>
              </span>
              <Check
                className="mt-0.5 size-4 shrink-0 opacity-0 transition-opacity group-has-data-checked/theme:opacity-100"
                aria-hidden="true"
              />
            </span>
          </Label>
        ))}
      </RadioGroup>
    </SettingsGroup>
  );
}
