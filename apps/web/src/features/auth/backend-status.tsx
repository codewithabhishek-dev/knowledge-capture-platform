import type { GatePhase } from "@/features/auth/use-backend-gate";
import { cn } from "@/lib/utils";

const MESSAGES: Partial<Record<GatePhase, string>> = {
  checking: "Checking server availability...",
  waking: "Our server is waking up. This may take up to a minute.",
  ready: "Server connected. Continuing...",
};

/** Label for a busy authentication button; `readyLabel` covers the sign-in call itself. */
export function gateLabel(phase: GatePhase, readyLabel: string): string {
  if (phase === "checking") return "Checking server...";
  if (phase === "waking") return "Waking up server...";
  return readyLabel;
}

// Always mounted so screen readers announce changes. Only the long wait is shown on screen; the
// other steps are usually too short to read and the button already names them.
export function BackendStatus({ phase }: { phase: GatePhase }) {
  return (
    <p
      role="status"
      className={cn(
        phase === "waking" ? "mt-3 text-center text-sm text-muted-foreground" : "sr-only",
      )}
    >
      {MESSAGES[phase]}
    </p>
  );
}
