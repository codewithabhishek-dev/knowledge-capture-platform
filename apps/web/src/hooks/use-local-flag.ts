"use client";

import { useCallback, useSyncExternalStore } from "react";

const EVENT = "local-flag-change";

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

/** A boolean kept in localStorage (this browser only). Reads false on the server and while storage is unavailable. */
export function setLocalFlag(key: string, value: boolean) {
  try {
    if (value) window.localStorage.setItem(key, "1");
    else window.localStorage.removeItem(key);
  } catch {
    // Storage can be blocked; the flag then simply stays unset.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useLocalFlag(key: string): [boolean, (value: boolean) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return window.localStorage.getItem(key) === "1";
      } catch {
        return false;
      }
    },
    () => false,
  );
  const set = useCallback((next: boolean) => setLocalFlag(key, next), [key]);
  return [value, set];
}
