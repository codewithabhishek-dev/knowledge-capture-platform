"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { apiRequest } from "@/lib/api-request";
import { EXTENSION_CONNECTED_FLAG } from "@/features/extension/connection-flag";
import { setLocalFlag } from "@/hooks/use-local-flag";
import { clearSnapshots } from "@/lib/query-snapshot";

export function useSignOut() {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setSigningOut(true);
    setError("");
    try {
      if (localStorage.getItem(EXTENSION_CONNECTED_FLAG) === "1") {
        try {
          await apiRequest("/extension/sessions/revoke", { method: "POST" });
        } catch {
          setError("We could not disconnect the browser extension. Please try signing out again.");
          return;
        }
        setLocalFlag(EXTENSION_CONNECTED_FLAG, false);
      }

      const { error: signOutError } = await createSupabaseBrowserClient().auth.signOut();
      if (signOutError) {
        setError("We could not sign you out. Please try again.");
        return;
      }
      clearSnapshots();
      router.replace("/");
    } catch {
      setError("We could not reach the sign-in service. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return { signOut, signingOut, error };
}
