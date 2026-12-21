"use client";

import { useState } from "react";
import { Loader2, Puzzle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ExtensionMessageError } from "@/features/extension/extension-bridge";
import {
  useConnectExtension,
  useExtensionConnection,
  useExtensionProbe,
  useWebsiteUserId,
} from "@/features/extension/use-extension-connection";
import { cn } from "@/lib/utils";

const TAB_CLASS =
  "pointer-events-auto relative h-8 max-w-full gap-1.5 rounded-t-none border-t-0 bg-glass-surface px-3 text-xs shadow-glass backdrop-blur-xl";

/**
 * A small tab hanging from the header's bottom edge while this browser's extension is not
 * connected to the signed-in user. It renders nothing while the status is unknown and when connected.
 * Connecting needs no popup: the website pairs the extension itself (see `connectExtension`).
 */
export function ConnectExtensionTab() {
  const probe = useExtensionProbe();
  const backend = useExtensionConnection();
  const userId = useWebsiteUserId();
  const connect = useConnectExtension();
  const [confirmSwitch, setConfirmSwitch] = useState(false);

  // The Chrome Web Store listing. Unset until the extension is published; nothing is guessed.
  const storeUrl = process.env.NEXT_PUBLIC_EXTENSION_STORE_URL;
  const status = probe.data;
  if (!status || (status.status === "connected" && userId.data === undefined)) return null;

  const connecting = connect.isPending;
  const otherAccount = status.status === "connected" && status.userId !== userId.data;
  if (status.status === "connected" && !otherAccount) return null;
  // Not reachable here but connected elsewhere (another browser): nothing to install or connect.
  if (status.status === "unreachable" && backend.data?.connected !== false) return null;

  function runConnect(replace: boolean) {
    connect.mutate(
      { replace },
      {
        onSuccess: () => toast.success("Extension connected"),
        onError: (error) => {
          // The extension saw another account even though the earlier check did not: ask first.
          if (error instanceof ExtensionMessageError && error.kind === "account_mismatch") {
            setConfirmSwitch(true);
            return;
          }
          toast.error(error.message);
        },
      },
    );
  }

  return (
    <div className="pointer-events-none absolute inset-x-0 top-full z-10 flex justify-center gap-2 px-4">
      {status.status === "unreachable" ? (
        <>
          {storeUrl ? (
            <Button asChild variant="outline" size="sm" className={TAB_CLASS}>
              <a href={storeUrl} target="_blank" rel="noopener noreferrer">
                <Puzzle aria-hidden="true" />
                <span className="truncate">Install Extension</span>
              </a>
            </Button>
          ) : (
            <Button type="button" variant="outline" size="sm" disabled className={TAB_CLASS}>
              <Puzzle aria-hidden="true" />
              <span className="truncate">Extension not detected</span>
            </Button>
          )}
          <CheckAgainButton busy={probe.isFetching} onClick={() => void probe.refetch()} />
        </>
      ) : status.status === "error" ? (
        <>
          <span role="alert" className="sr-only">
            {status.message}
          </span>
          <Button type="button" variant="outline" size="sm" className={TAB_CLASS} title={status.message}>
            <Puzzle aria-hidden="true" />
            <span className="truncate">Extension check failed</span>
          </Button>
          <CheckAgainButton busy={probe.isFetching} onClick={() => void probe.refetch()} />
        </>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-disabled={connecting}
          aria-busy={connecting}
          onClick={() => {
            if (connecting) return;
            if (otherAccount) setConfirmSwitch(true);
            else runConnect(false);
          }}
          // Hover and keyboard focus stop the blink (animate-none shows it at full strength);
          // reduced motion keeps it static. The ::after widens the touch target without a taller tab.
          className={cn(
            TAB_CLASS,
            "after:absolute after:-inset-x-1 after:-bottom-2 after:top-0 after:content-['']",
            !connecting &&
              "motion-safe:animate-connect-blink motion-safe:hover:animate-none motion-safe:focus-visible:animate-none",
          )}
        >
          {connecting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Puzzle aria-hidden="true" />}
          <span className="truncate">
            {connecting ? "Connecting…" : otherAccount ? "Switch extension account" : "Connect Extension"}
          </span>
        </Button>
      )}
      {/* Outside the button, whose children are presentational to screen readers. */}
      <span role="status" className="sr-only">
        {connecting ? "Connecting the extension" : ""}
      </span>

      <AlertDialog open={confirmSwitch} onOpenChange={setConfirmSwitch}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace the connected account?</AlertDialogTitle>
            <AlertDialogDescription>
              The extension is connected to a different account. Switching disconnects that account and
              connects the extension to the one you are signed in with here.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => runConnect(true)}>Switch account</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function CheckAgainButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" className={TAB_CLASS} onClick={onClick} aria-busy={busy}>
      <RefreshCw className={cn(busy && "animate-spin")} aria-hidden="true" />
      <span className="truncate">Check again</span>
    </Button>
  );
}
