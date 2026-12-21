"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-request";
import { connectExtension, probeExtension, type PairingRequest } from "@/features/extension/extension-bridge";
import { EXTENSION_CONNECTED_FLAG } from "@/features/extension/connection-flag";
import { setLocalFlag } from "@/hooks/use-local-flag";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

// 15 s matches the capture list refresh (LIBRARY_REFRESH_MS) and costs one cheap indexed query.
const CONNECTION_POLL_MS = 15_000;

export const extensionConnectionKey = ["extension", "connection"] as const;
export const extensionProbeKey = ["extension", "probe"] as const;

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
    // The extension can be revoked or reconnected from its own popup or another tab; polling keeps
    // this tab honest without a push channel. It pauses while the tab is hidden.
    refetchInterval: CONNECTION_POLL_MS,
  });
}

/** What the installed extension in this browser reports (reachable? connected as whom?). */
export function useExtensionProbe() {
  return useQuery({
    queryKey: extensionProbeKey,
    queryFn: probeExtension,
    staleTime: 0,
    // Coming back from the Web Store or the extension's popup is when this changes.
    refetchOnWindowFocus: true,
    refetchInterval: CONNECTION_POLL_MS,
  });
}

/** The id of the signed-in website user, read from the Supabase session (verified by the backend on every call). */
export function useWebsiteUserId() {
  return useQuery({
    queryKey: ["website-user-id"],
    queryFn: async () => {
      const { data, error } = await createSupabaseBrowserClient().auth.getSession();
      if (error || !data.session) throw new Error("You are signed out. Please sign in again.");
      return data.session.user.id;
    },
    staleTime: Infinity,
  });
}

// The backend binds this code to the user of the website session in the Authorization header.
function requestPairingCode(request: PairingRequest): Promise<string> {
  return apiRequest<{ authorization_code: string }>("/extension/authorize", {
    method: "POST",
    body: { ...request, response_type: "code", code_challenge_method: "S256" },
  }).then((response) => response.authorization_code);
}

/**
 * Pairs the installed extension with the signed-in user, without opening the popup. Pass
 * `{ replace: true }` only after the user confirmed replacing another account.
 */
export function useConnectExtension() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (options?: { replace?: boolean }) => {
      const { data, error } = await createSupabaseBrowserClient().auth.getSession();
      if (error || !data.session) throw new Error("You are signed out. Please sign in again.");
      await connectExtension({
        userId: data.session.user.id,
        replace: options?.replace ?? false,
        authorize: requestPairingCode,
      });
    },
    onSuccess: () => setLocalFlag(EXTENSION_CONNECTED_FLAG, true),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: extensionConnectionKey }),
        queryClient.invalidateQueries({ queryKey: extensionProbeKey }),
      ]),
  });
}

/** Revokes this user's extension sessions on the backend (the same call website sign-out makes). */
export function useDisconnectExtension() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest("/extension/sessions/revoke", { method: "POST" }),
    onSuccess: () => setLocalFlag(EXTENSION_CONNECTED_FLAG, false),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: extensionConnectionKey }),
        queryClient.invalidateQueries({ queryKey: extensionProbeKey }),
      ]),
  });
}
