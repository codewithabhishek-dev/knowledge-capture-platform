"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toAuthenticatedUser } from "@/lib/auth-user";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AuthenticatedUser } from "@/types/auth";

// Client-side session check for the dashboard. Redirects to login when there is no session.
// The proxy (src/proxy.ts) is the first line of defence; this keeps the UI honest after sign-out.
export function useAuthSession() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [loading, setLoading] = useState(true);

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

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data.session) return signedOut();
        setUser(toAuthenticatedUser(data.session.user));
        setLoading(false);
      })
      .catch(() => {
        if (active) signedOut();
      });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session) {
        setUser(toAuthenticatedUser(session.user));
        setLoading(false);
      } else if (event === "SIGNED_OUT") {
        signedOut();
      }
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [pathname, router]);

  return { user, loading };
}
