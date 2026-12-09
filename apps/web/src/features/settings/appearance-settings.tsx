"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

const OPTIONS: { value: string; label: string; hint: string; icon: LucideIcon }[] = [
  { value: "light", label: "Light", hint: "Bright surfaces", icon: Sun },
  { value: "dark", label: "Dark", hint: "Low-light surfaces", icon: Moon },
  { value: "system", label: "System", hint: "Match your device", icon: Monitor },
];

// The stored theme is only known in the browser; render a neutral state until then so
// server and first client render match.
const subscribeNothing = () => () => {};

export function AppearanceSettings() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);

  return (
    <section aria-labelledby="appearance-heading" className="space-y-3">
      <h3 id="appearance-heading" className="text-sm font-medium">
        Theme
      </h3>
      <RadioGroup
        value={mounted ? theme : undefined}
        onValueChange={setTheme}
        aria-labelledby="appearance-heading"
        className="grid max-w-lg gap-2 sm:grid-cols-3"
      >
        {OPTIONS.map(({ value, label, hint, icon: Icon }) => (
          <Label
            key={value}
            htmlFor={`theme-${value}`}
            className="flex cursor-pointer items-start gap-3 rounded-md border border-border bg-glass-field p-3 text-sm transition-colors duration-150 hover:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring has-data-checked:border-foreground/40 has-data-checked:bg-accent"
          >
            <RadioGroupItem value={value} id={`theme-${value}`} className="mt-0.5" />
            <span className="grid gap-0.5">
              <span className="flex items-center gap-1.5 font-medium">
                <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                {label}
              </span>
              <span className="text-xs font-normal text-muted-foreground">{hint}</span>
            </span>
          </Label>
        ))}
      </RadioGroup>
    </section>
  );
}
