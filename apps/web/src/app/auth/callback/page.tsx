"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { safeInternalPath } from "@/lib/auth-navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<CallbackStatus />}>
      <AuthCallbackContent />
    </Suspense>
  );
}

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const code = searchParams.get("code");
  const next = safeInternalPath(searchParams.get("next"));
  const [error, setError] = useState("");
  const supabase = createSupabaseBrowserClient();

  useEffect(() => {
    let active = true;
    if (!code) return () => { active = false; };

    supabase.auth
      .exchangeCodeForSession(code)
      .then(({ error: exchangeError }) => {
        if (!active) return;
        if (exchangeError) {
          setError("This sign-in link is invalid or has expired. Request a new one and try again.");
          return;
        }
        router.replace(next);
      })
      .catch(() => {
        if (active) setError("We could not complete sign in. Please request a new link and try again.");
      });

    return () => {
      active = false;
    };
  }, [code, next, router, supabase]);

  const displayError = error || (!code ? "The sign-in link is missing its verification code." : "");

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      {displayError ? (
        <section className="w-full max-w-md text-center">
          <p role="alert" className="mb-5 text-sm text-red-700 dark:text-red-300">
            {displayError}
          </p>
          <Link href="/auth/login" className="text-blue-600 hover:text-blue-500">
            Return to sign in
          </Link>
        </section>
      ) : (
        <CallbackStatus />
      )}
    </main>
  );
}

function CallbackStatus() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12" role="status" aria-live="polite">
      <div className="text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600" />
        <p className="mt-4 text-zinc-600 dark:text-zinc-400">Completing sign in...</p>
      </div>
    </main>
  );
}
