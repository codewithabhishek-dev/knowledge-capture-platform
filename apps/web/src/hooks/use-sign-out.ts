"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function useSignOut() {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setSigningOut(true);
    setError("");
    try {
      const { error: signOutError } = await createSupabaseBrowserClient().auth.signOut();
      if (signOutError) {
        setError("We could not sign you out. Please try again.");
        return;
      }
      router.replace("/");
    } catch {
      setError("We could not reach the sign-in service. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return { signOut, signingOut, error };
}
