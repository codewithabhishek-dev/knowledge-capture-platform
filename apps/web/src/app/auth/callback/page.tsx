"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { safeInternalPath } from "@/lib/auth-navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

// One attempt per code. A code works once, and React Strict Mode runs effects twice in
// development, so a second attempt would fail and show a false "expired" message.
const signIns = new Map<string, Promise<boolean>>();

function completeSignIn(code: string): Promise<boolean> {
  let attempt = signIns.get(code);
  if (!attempt) {
    attempt = (async () => {
      const { auth } = createSupabaseBrowserClient();
      // The Supabase client exchanges the code in the URL itself when it starts, which uses up
      // the PKCE verifier. Wait for that and only exchange here if it did not create a session.
      const { data } = await auth.getSession();
      if (data.session) return true;
      const { error } = await auth.exchangeCodeForSession(code);
      return !error;
    })();
    signIns.set(code, attempt);
  }
  return attempt;
}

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
  // Set by Supabase when the provider refuses, e.g. the user cancelled on Google's screen.
  const providerError = searchParams.has("error") || searchParams.has("error_description");
  const next = safeInternalPath(searchParams.get("next"));
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    if (providerError) {
      // Keep `next`, so cancelling Google while connecting the extension does not lose that request.
      const rawNext = searchParams.get("next");
      router.replace(
        rawNext ? `/auth/login?error=oauth&next=${encodeURIComponent(next)}` : "/auth/login?error=oauth",
      );
      return () => { active = false; };
    }
    if (!code) return () => { active = false; };

    completeSignIn(code)
      .then((signedIn) => {
        if (!active) return;
        if (!signedIn) {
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
  }, [code, next, providerError, router, searchParams]);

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
