"use client";

import { Loader2, Puzzle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConnectExtension, useExtensionConnection } from "@/features/extension/use-extension-connection";
import { cn } from "@/lib/utils";

/**
 * A small tab hanging from the header's bottom edge while the signed-in user has no active
 * extension session. It renders nothing when connected or while the status is unknown.
 */
export function ConnectExtensionTab() {
  const connection = useExtensionConnection();
  const connect = useConnectExtension();

  if (connection.data?.connected !== false) return null;

  const connecting = connect.isPending;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-full z-10 flex justify-center px-4">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-disabled={connecting}
        aria-busy={connecting}
        onClick={() => {
          if (connecting) return;
          connect.mutate(undefined, { onError: (error) => toast.error(error.message) });
        }}
        // Hover and keyboard focus stop the blink (animate-none shows it at full strength);
        // reduced motion keeps it static. The ::after widens the touch target without a taller tab.
        className={cn(
          "pointer-events-auto relative h-8 max-w-full gap-1.5 rounded-t-none border-t-0 bg-glass-surface px-3 text-xs shadow-glass backdrop-blur-xl",
          "after:absolute after:-inset-x-1 after:-bottom-2 after:top-0 after:content-['']",
          !connecting &&
            "motion-safe:animate-connect-blink motion-safe:hover:animate-none motion-safe:focus-visible:animate-none",
        )}
      >
        {connecting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Puzzle aria-hidden="true" />}
        <span className="truncate">{connecting ? "Connecting…" : "Connect Extension"}</span>
      </Button>
      {/* Outside the button, whose children are presentational to screen readers. */}
      <span role="status" className="sr-only">
        {connecting ? "Connecting the extension" : ""}
      </span>
    </div>
  );
}
