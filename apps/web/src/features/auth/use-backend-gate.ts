"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AuthResult } from "@/features/auth/auth-actions";
import { BackendUnavailableError, waitForBackend } from "@/lib/backend-readiness";

export type GateAction = "email" | "google";
/** "ready" means the backend answered and the sign-in call itself is running. */
export type GatePhase = "idle" | "checking" | "waking" | "ready" | "timeout";

const IDLE = { action: null, phase: "idle" } as const;

/**
 * Runs one authentication action at a time, and only after the backend is awake. The action
 * itself is called at most once and never retried.
 */
export function useBackendGate() {
  const [gate, setGate] = useState<{ action: GateAction | null; phase: GatePhase }>(IDLE);
  const locked = useRef(false);
  // Set only while waiting for the backend; a sign-in call already sent cannot be cancelled.
  const waiting = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    waiting.current?.abort();
    setGate((current) => (current.phase === "ready" ? current : IDLE));
  }, []);

  // Leaving the screen must not sign the user in later from a form they can no longer see.
  useEffect(() => () => waiting.current?.abort(), []);

  async function run(action: GateAction, proceed: () => Promise<AuthResult>): Promise<AuthResult> {
    if (locked.current) return { status: "cancelled" };
    locked.current = true;
    const controller = new AbortController();
    waiting.current = controller;
    let keepLocked = false;
    try {
      setGate({ action, phase: "checking" });
      await waitForBackend({
        signal: controller.signal,
        onPhase: (phase) => setGate({ action, phase }),
      });
      if (controller.signal.aborted) return { status: "cancelled" };
      waiting.current = null;
      setGate({ action, phase: "ready" });

      const result = await proceed();
      // A started Google sign-in is leaving the page, so it stays busy until the page unloads.
      keepLocked = action === "google" && result.status === "success";
      if (!keepLocked) setGate(IDLE);
      return result;
    } catch (error) {
      if (controller.signal.aborted) return { status: "cancelled" };
      if (!(error instanceof BackendUnavailableError)) throw error;
      setGate({ action, phase: "timeout" });
      return { status: "error", message: error.message };
    } finally {
      waiting.current = null;
      locked.current = keepLocked;
    }
  }

  return { ...gate, run, cancel };
}
