import { useCallback, useEffect, useState } from "react";

export type ThemePreference = "system" | "light" | "dark";

const STORAGE_KEY = "kcTheme";
const ORDER: ThemePreference[] = ["system", "light", "dark"];

function resolve(preference: ThemePreference): "light" | "dark" {
  if (preference !== "system") return preference;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/**
 * Light, dark or system, like the website's theme setting. The website keeps its choice in its
 * own page storage, which an extension cannot read, so the popup keeps its own copy (not a secret).
 * The `dark` class switches the same tokens the website uses.
 */
export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>("system");

  useEffect(() => {
    chrome.storage.local.get(STORAGE_KEY).then((values) => {
      const saved = values[STORAGE_KEY];
      if (ORDER.includes(saved as ThemePreference)) setPreference(saved as ThemePreference);
    });
  }, []);

  useEffect(() => {
    const apply = () => document.documentElement.classList.toggle("dark", resolve(preference) === "dark");
    apply();
    if (preference !== "system") return;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [preference]);

  const cycle = useCallback(() => {
    const next = ORDER[(ORDER.indexOf(preference) + 1) % ORDER.length];
    setPreference(next);
    void chrome.storage.local.set({ [STORAGE_KEY]: next });
  }, [preference]);

  return { preference, cycle };
}
