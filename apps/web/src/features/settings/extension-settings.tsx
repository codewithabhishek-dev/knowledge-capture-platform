"use client";

import { useState } from "react";
import { Puzzle } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useConnectExtension,
  useDisconnectExtension,
  useExtensionConnection,
} from "@/features/extension/use-extension-connection";
import { SettingsGroup, SettingsRow, SettingsRows } from "@/features/settings/settings-layout";
import { cn } from "@/lib/utils";

function StatusDot({ connected }: { connected: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-2 rounded-full", connected ? "bg-emerald-500" : "bg-muted-foreground/50")}
    />
  );
}

// Shows what the backend reports (an active extension session) and offers the matching action.
export function ExtensionSettings() {
  const connection = useExtensionConnection();
  const connect = useConnectExtension();
  const disconnect = useDisconnectExtension();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (connection.isPending) return <Skeleton className="h-16 rounded-md" aria-busy="true" />;
  if (connection.isError) {
    return (
      <div role="alert" className="space-y-2 text-sm">
        <p className="text-destructive">We could not check the extension connection.</p>
        <Button variant="outline" size="sm" onClick={() => void connection.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const connected = connection.data.connected;

  function handleConnect() {
    connect.mutate(undefined, { onError: (error) => toast.error(error.message) });
  }

  function handleDisconnect() {
    disconnect.mutate(undefined, {
      onSuccess: () => {
        toast.success("Extension disconnected");
        setConfirmOpen(false);
      },
    });
  }

  return (
    <SettingsGroup title="Browser extension" description="Save selected text from any page into your library.">
      <SettingsRows>
        <SettingsRow
          title={
            <span className="flex items-center gap-2">
              <Puzzle className="size-4 text-muted-foreground" aria-hidden="true" />
              Chrome extension
            </span>
          }
          description={
            <span role="status" className="flex items-center gap-1.5">
              <StatusDot connected={connected} />
              {connect.isPending ? "Connecting…" : connected ? "Connected" : "Not connected"}
            </span>
          }
        >
          {connected ? (
            <Button variant="outline" size="sm" onClick={() => setConfirmOpen(true)}>
              Disconnect
            </Button>
          ) : (
            <Button size="sm" onClick={handleConnect} disabled={connect.isPending}>
              {connect.isPending ? "Connecting…" : "Connect"}
            </Button>
          )}
        </SettingsRow>
      </SettingsRows>

      <AlertDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) disconnect.reset();
          setConfirmOpen(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect the extension?</AlertDialogTitle>
            <AlertDialogDescription>
              The extension stops saving captures until you connect it again. Your saved captures are kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {disconnect.error && (
            <p role="alert" className="text-sm text-destructive">
              {disconnect.error.message}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={disconnect.isPending}>Cancel</AlertDialogCancel>
            {/* A plain Button so the dialog stays open if the request fails. */}
            <Button variant="destructive" onClick={handleDisconnect} disabled={disconnect.isPending}>
              {disconnect.isPending ? "Disconnecting…" : "Disconnect"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsGroup>
  );
}
