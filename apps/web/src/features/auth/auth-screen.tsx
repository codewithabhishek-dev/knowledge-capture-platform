"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { safeInternalPath } from "@/lib/auth-navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { handleTabListKeyDown } from "@/lib/tab-navigation";
import { cn } from "@/lib/utils";
import {
  AUTH_MODE_ORDER,
  AUTH_MODES,
  type AuthMode,
} from "@/features/auth/auth-config";
import {
  sendPasswordReset,
  signInWithEmail,
  signUpWithEmail,
  type AuthResult,
} from "@/features/auth/auth-actions";
import { AuthForm } from "@/features/auth/auth-form";
import type { FormValues } from "@/features/auth/validation";
import { AuthPoster } from "@/features/auth/auth-poster";

export function AuthScreen({ initialMode }: { initialMode: AuthMode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeInternalPath(searchParams.get("next"));
  const registered = searchParams.get("registered") === "true";
  const hasQueryError = searchParams.has("error");
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [sessionError, setSessionError] = useState("");
  const [checkingSession, setCheckingSession] = useState(true);
  const config = AUTH_MODES[mode];

  // Signed-in visitors skip the form and continue to the page they asked for.
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setSessionError("We could not check your sign-in status. Please try again.");
        else if (data.session) router.replace(nextPath);
        setCheckingSession(false);
      })
      .catch(() => {
        if (!active) return;
        setSessionError("We could not check your sign-in status. Please try again.");
        setCheckingSession(false);
      });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) router.replace(nextPath);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [nextPath, router]);

  function switchMode(next: AuthMode) {
    if (next === mode) return;
    setMode(next);
    // Keep the address bar truthful without a navigation, so the transition stays smooth.
    const query = searchParams.has("next") ? `?next=${encodeURIComponent(nextPath)}` : "";
    window.history.replaceState(null, "", `${AUTH_MODES[next].path}${query}`);
  }

  async function handleSubmit(submitMode: AuthMode, values: FormValues): Promise<AuthResult> {
    const result =
      submitMode === "signin"
        ? await signInWithEmail(values)
        : await signUpWithEmail(values, nextPath);
    if (result.status === "success") router.replace(nextPath);
    return result;
  }

  const modeIndex = AUTH_MODE_ORDER.indexOf(mode);
  const notice = sessionError || (hasQueryError ? "Sign in could not be completed. Please try again." : "");

  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <section className="flex flex-col bg-background px-6 py-8 sm:px-12 lg:px-16">
        <Link href="/" className="w-fit text-sm font-semibold tracking-tight text-foreground">
          Knowledge Capture
        </Link>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <div
            role="tablist"
            aria-label="Account"
            onKeyDown={(event) =>
              handleTabListKeyDown(event, modeIndex, AUTH_MODE_ORDER.length, (i) => switchMode(AUTH_MODE_ORDER[i]))
            }
            className="mb-8 grid grid-cols-2 rounded-lg border border-line bg-surface p-1"
          >
            {AUTH_MODE_ORDER.map((tabMode) => (
              <button
                key={tabMode}
                type="button"
                role="tab"
                id={`auth-tab-${tabMode}`}
                aria-selected={tabMode === mode}
                aria-controls="auth-panel"
                tabIndex={tabMode === mode ? 0 : -1}
                onClick={() => switchMode(tabMode)}
                className={cn(
                  "h-9 rounded-md text-sm font-medium transition-colors",
                  tabMode === mode
                    ? "bg-surface-soft text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {AUTH_MODES[tabMode].tabLabel}
              </button>
            ))}
          </div>

          <div id="auth-panel" role="tabpanel" aria-labelledby={`auth-tab-${mode}`}>
            <div key={mode} className="animate-popup-in">
              <h1 className="text-3xl font-semibold tracking-tight text-foreground">{config.heading}</h1>
              <p className="mt-2 mb-7 text-sm leading-relaxed text-muted-foreground">{config.subcopy}</p>
            </div>

            {registered && (
              <p className="mb-5 rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-3 text-sm text-emerald-200">
                Your account is ready. Sign in to continue.
              </p>
            )}
            {notice && (
              <p role="alert" className="mb-5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                {notice}
              </p>
            )}

            <AuthForm
              mode={mode}
              disabled={checkingSession}
              onSubmit={handleSubmit}
              onForgotPassword={sendPasswordReset}
            />
          </div>

          <p className="mt-8 text-center text-sm text-muted-foreground">
            {config.switchPrompt}{" "}
            <button
              type="button"
              onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
              className="rounded font-medium text-accent underline-offset-4 hover:underline"
            >
              {config.switchLabel}
            </button>
          </p>
        </div>
      </section>

      {/* Last in the DOM so mobile and keyboard users reach the form first; shown on the left from lg up. */}
      <aside aria-label="Product preview" className="relative flex overflow-hidden border-t border-border/50 lg:order-first lg:min-h-screen lg:border-t-0 lg:border-r">
        <AuthPoster mode={mode} />
      </aside>
    </main>
  );
}
