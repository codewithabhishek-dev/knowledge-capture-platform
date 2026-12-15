"use client";

import { useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-request";
import { persistSnapshots, restoreSnapshots } from "@/lib/query-snapshot";

export function QueryProvider({ userId, children }: { userId: string; children: ReactNode }) {
  // One client per browser session; created in state so it survives re-renders.
  const [client] = useState(() => {
    const queryClient = new QueryClient({
      defaultOptions: {
        // 30 s avoids refetching the sidebar lists on every navigation.
        queries: {
          staleTime: 30_000,
          // Retry once for transient failures, never for 4xx answers (404, 422, 401 will not change).
          retry: (count, error) =>
            !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 1,
          refetchOnWindowFocus: false,
        },
      },
      });
    // Saved sidebar lists appear immediately; they are older than staleTime, so they refetch.
    restoreSnapshots(queryClient, userId);
    return queryClient;
  });
  useEffect(() => persistSnapshots(client, userId), [client, userId]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
