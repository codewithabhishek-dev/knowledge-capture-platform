"use client";

import { useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, ServerOff } from "lucide-react";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getBackendState, retryBackend, subscribeBackendState } from "@/lib/backend-readiness";

/** Says why the dashboard is still loading, and offers a retry when the server never answered. */
export function BackendBanner() {
  const state = useSyncExternalStore(subscribeBackendState, getBackendState, getBackendState);
  const queryClient = useQueryClient();

  async function retry() {
    try {
      await retryBackend();
    } catch {
      return; // The banner already shows why.
    }
    // Only what failed is loaded again; cached data is left alone.
    await queryClient.refetchQueries({ type: "active", predicate: (query) => query.state.status === "error" });
  }

  if (state.status === "ok") return null;

  const waking = state.status === "waking";
  return (
    <div className="px-4 pt-4">
      <Alert variant={waking ? "default" : "destructive"} role={waking ? "status" : "alert"}>
        {waking ? <Loader2 aria-hidden className="animate-spin" /> : <ServerOff aria-hidden />}
        <AlertDescription>
          {waking ? "Our server is waking up. This may take up to a minute." : state.message}
        </AlertDescription>
        {!waking && (
          <AlertAction>
            <Button variant="outline" size="sm" onClick={() => void retry()}>
              Try again
            </Button>
          </AlertAction>
        )}
      </Alert>
    </div>
  );
}
