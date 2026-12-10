"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CheckCircle2, Library, LayoutDashboard } from "lucide-react";
import { PageContainer } from "@/components/shared/page-container";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EXTENSION_CONNECTED_FLAG } from "@/features/extension/connection-flag";
import { setLocalFlag } from "@/hooks/use-local-flag";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const NEXT_STEPS = [
  "Select text on any webpage.",
  "Right-click and choose “Save to Knowledge Capture”.",
  "Review the selected content in the capture window.",
  "Choose a workspace and tags.",
  "Click Save. The capture appears in your library.",
];

function subscribeToLocation() {
  return () => {};
}

function getDisconnectedQuery() {
  return new URLSearchParams(window.location.search).get("disconnected") === "1";
}

function getDisconnectedQueryOnServer() {
  return false;
}

// Shown in a normal tab by the extension once its authorization has completed. It holds no
// tokens or codes, so reloading it is harmless.
export function ExtensionConnected() {
  const hasDisconnectedQuery = useSyncExternalStore(
    subscribeToLocation,
    getDisconnectedQuery,
    getDisconnectedQueryOnServer,
  );
  const [dismissed, setDismissed] = useState(false);
  const disconnected = hasDisconnectedQuery && !dismissed;

  useEffect(() => {
    setLocalFlag(EXTENSION_CONNECTED_FLAG, !hasDisconnectedQuery);
  }, [hasDisconnectedQuery]);

  return (
    <PageContainer className="max-w-2xl">
      <Card>
        <CardHeader>
          {!disconnected && <CheckCircle2 className="size-8 text-foreground" aria-hidden="true" />}
          <CardTitle role="status" className="text-xl">
            {disconnected ? "Chrome extension disconnected." : "Chrome extension connected successfully!"}
          </CardTitle>
          <CardDescription>
            {disconnected
              ? "Open the extension from your browser toolbar and choose Connect whenever you are ready."
              : "You can now save knowledge from any page you visit."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {!disconnected && (
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
              {NEXT_STEPS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          )}
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/app">
                <LayoutDashboard aria-hidden="true" /> Open your workspace
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/app/captures">
                <Library aria-hidden="true" /> Open your library
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
      <Dialog open={disconnected} onOpenChange={(open) => setDismissed(!open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Extension disconnected</DialogTitle>
            <DialogDescription>
              To reconnect, open the Knowledge Capture extension from your browser toolbar and choose Connect.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button asChild variant="outline">
              <Link href="/app/settings?section=extension">View reconnect steps</Link>
            </Button>
            <Button onClick={() => setDismissed(true)}>Got it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
