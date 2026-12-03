import { useCallback, useSyncExternalStore } from "react";

// Only the email address is stored (never the password or a token), so "Remember me" is
// a convenience for pre-filling the field; the Supabase session itself is unaffected.
const STORAGE_KEY = "auth.remembered-email";

function readEmail(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    // Storage can be blocked (private mode, policies); remembering is optional.
    return "";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export function useRememberedEmail() {
  // The server snapshot is empty, so hydration matches and the value appears on the client.
  const rememberedEmail = useSyncExternalStore(subscribe, readEmail, () => "");

  const remember = useCallback((value: string | null) => {
    try {
      if (value) window.localStorage.setItem(STORAGE_KEY, value);
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // See readEmail.
    }
  }, []);

  return { rememberedEmail, remember };
}
