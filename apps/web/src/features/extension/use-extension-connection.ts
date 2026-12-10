"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-request";
import { requestExtensionConnect } from "@/features/extension/extension-bridge";
import { EXTENSION_CONNECTED_FLAG } from "@/features/extension/connection-flag";
import { setLocalFlag } from "@/hooks/use-local-flag";

export const extensionConnectionKey = ["extension", "connection"] as const;

/**
 * Whether the backend holds an active extension session for this user (the source of truth:
 * disconnecting in the popup, expiry and revocation all change it). There is no push channel, so it is
 * rechecked whenever the user returns to the tab, which is when they come back from the extension.
 */
export function useExtensionConnection() {
  return useQuery({
    queryKey: extensionConnectionKey,
    queryFn: () => apiRequest<{ connected: boolean }>("/extension/connection"),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

/** Runs the extension's connect flow, then rechecks the backend (also after a failure or cancel). */
export function useConnectExtension() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: requestExtensionConnect,
    onSettled: () => queryClient.invalidateQueries({ queryKey: extensionConnectionKey }),
  });
}

/** Revokes this user's extension sessions on the backend (the same call website sign-out makes). */
export function useDisconnectExtension() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest("/extension/sessions/revoke", { method: "POST" }),
    onSuccess: () => setLocalFlag(EXTENSION_CONNECTED_FLAG, false),
    onSettled: () => queryClient.invalidateQueries({ queryKey: extensionConnectionKey }),
  });
}
