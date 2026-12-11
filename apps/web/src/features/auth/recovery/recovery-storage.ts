import { useMemo, useSyncExternalStore } from "react";

// Only the email address and the time the code was sent are kept, in sessionStorage (cleared when
// the tab closes). Never the code or a password. The Supabase session is the real proof of recovery.
const STORAGE_KEY = "auth.recovery-request";

/** Matches the resend cooldown: also stops the email step from re-sending within this window. */
export const RESEND_COOLDOWN_SECONDS = 60;

export interface RecoveryRequest {
  email: string;
  /** Epoch milliseconds of the last successful send. */
  sentAt: number;
}

const listeners = new Set<() => void>();

function readRaw(): string {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    // Storage can be blocked; the flow then restarts at the email step on refresh.
    return "";
  }
}

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export function parseRecoveryRequest(raw: string): RecoveryRequest | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { email, sentAt } = value as Record<string, unknown>;
    if (typeof email !== "string" || !email || typeof sentAt !== "number") return null;
    return { email, sentAt };
  } catch {
    return null;
  }
}

export function readRecoveryRequest(): RecoveryRequest | null {
  return parseRecoveryRequest(readRaw());
}

export function saveRecoveryRequest(email: string, sentAt = Date.now()): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ email, sentAt }));
  } catch {
    // See readRaw.
  }
  notify();
}

export function clearRecoveryRequest(): void {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // See readRaw.
  }
  notify();
}

/** The pending recovery request, or null on the server and when none exists. */
export function useRecoveryRequest(): RecoveryRequest | null {
  const raw = useSyncExternalStore(subscribe, readRaw, () => "");
  return useMemo(() => parseRecoveryRequest(raw), [raw]);
}

export function secondsUntilResend(sentAt: number, now = Date.now()): number {
  const elapsed = Math.floor((now - sentAt) / 1000);
  return Math.min(RESEND_COOLDOWN_SECONDS, Math.max(0, RESEND_COOLDOWN_SECONDS - elapsed));
}

/** "ada.lovelace@example.com" becomes "ad•••••@example.com". */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return email;
  const local = email.slice(0, at);
  const visible = local.slice(0, Math.min(2, local.length - 1));
  return `${visible}${"•".repeat(Math.max(3, local.length - visible.length))}${email.slice(at)}`;
}
