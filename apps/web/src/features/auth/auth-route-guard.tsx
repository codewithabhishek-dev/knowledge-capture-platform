"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { getAuthRouteRedirect, isGuestOnlyPath } from "@/lib/auth-navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface RouteCheck {
  routeKey: string;
  status: "ready" | "error" | "redirecting";
}

function subscribeToHydration() {
  return () => {};
}

function getHydrationSnapshot() {
  return true;
}

function getServerHydrationSnapshot() {
  return false;
}

export function AuthRouteStatus() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12" role="status" aria-live="polite">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">Checking your sign-in status...</p>
    </main>
  );
}

export function AuthRouteGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const routeKey = search ? `${pathname}?${search}` : pathname;
  const [routeCheck, setRouteCheck] = useState<RouteCheck | null>(null);
  const guestOnlyPath = isGuestOnlyPath(pathname);
  const checkKey = guestOnlyPath ? "guest-account" : routeKey;
  const isHydrated = useSyncExternalStore(
    subscribeToHydration,
    getHydrationSnapshot,
    getServerHydrationSnapshot,
  );

  useEffect(() => {
    if (!guestOnlyPath) return;

    let active = true;
    let redirecting = false;
    let unsubscribe: (() => void) | undefined;

    function finishCheck(sessionExists: boolean) {
      if (!active) return;
      if (sessionExists) {
        const destination = getAuthRouteRedirect(
          pathname,
          new URLSearchParams(search),
          true,
        );
        if (destination) {
          redirecting = true;
          setRouteCheck({ routeKey: checkKey, status: "redirecting" });
          router.replace(destination);
          return;
        }
      }

      setRouteCheck({ routeKey: checkKey, status: "ready" });
    }

    void Promise.resolve()
      .then(() => {
        if (!active) return null;

        const supabase = createSupabaseBrowserClient();
        const { data } = supabase.auth.onAuthStateChange((event, session) => {
          if (session) {
            finishCheck(true);
          } else if (event === "SIGNED_OUT") {
            finishCheck(false);
          }
        });
        unsubscribe = () => data.subscription.unsubscribe();
        return supabase.auth.getSession();
      })
      .then((result) => {
        if (!active || !result || redirecting) return;

        const { data: sessionData, error } = result;
        if (error) {
          setRouteCheck({ routeKey: checkKey, status: "error" });
          return;
        }
        finishCheck(Boolean(sessionData.session));
      })
      .catch(() => {
        if (active) setRouteCheck({ routeKey: checkKey, status: "error" });
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [guestOnlyPath, pathname, routeKey, checkKey, router, search]);

  if (!guestOnlyPath || !isHydrated) return children;
  if (routeCheck?.routeKey !== checkKey || routeCheck.status === "redirecting") {
    return <AuthRouteStatus />;
  }
  if (routeCheck?.status === "error") {
    return (
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          We could not verify your sign-in. Please refresh and try again.
        </p>
      </main>
    );
  }

  return children;
}
