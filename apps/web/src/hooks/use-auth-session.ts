"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toAuthenticatedUser } from "@/lib/auth-user";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { TimeoutError, withTimeout } from "@/lib/with-timeout";
import type { AuthenticatedUser } from "@/types/auth";

// Reading the stored session is normally instant; it only hangs when the browser auth lock or
// network is stuck. Waiting longer would leave the user on a spinner with no way out.
const SESSION_TIMEOUT_MS = 8_000;

// Client-side session check for the dashboard. Redirects to login when there is no session.
// The proxy (src/proxy.ts) is the first line of defence; this keeps the UI honest after sign-out.
export function useAuthSession() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [loading, setLoading] = useState(true);
  // True when the session could not be read in time (not the same as signed out).
  const [timedOut, setTimedOut] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setTimedOut(false);
    setLoading(true);
    setAttempt((count) => count + 1);
  }, []);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let active = true;
    const next = pathname.startsWith("/app") ? pathname : "/app";
    const loginPath = `/auth/login?next=${encodeURIComponent(next)}`;

    function signedOut() {
      setUser(null);
      setLoading(false);
      router.replace(loginPath);
    }

    withTimeout(supabase.auth.getSession(), SESSION_TIMEOUT_MS)
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data.session) return signedOut();
        setUser(toAuthenticatedUser(data.session.user));
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        // A timeout says nothing about the session, so do not sign the user out.
        if (error instanceof TimeoutError) {
          setTimedOut(true);
          setLoading(false);
          return;
        }
        signedOut();
      });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session) {
        setUser(toAuthenticatedUser(session.user));
        setTimedOut(false);
        setLoading(false);
      } else if (event === "SIGNED_OUT") {
        signedOut();
      }
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [pathname, router, attempt]);

  return { user, loading, timedOut, retry };
}
