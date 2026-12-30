"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { safeInternalPath } from "@/lib/auth-navigation";
import { handleTabListKeyDown } from "@/lib/tab-navigation";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import {
  AUTH_MODE_ORDER,
  AUTH_MODES,
  type AuthMode,
} from "@/features/auth/auth-config";
import {
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  type AuthResult,
} from "@/features/auth/auth-actions";
import { AuthForm } from "@/features/auth/auth-form";
import { BackendStatus } from "@/features/auth/backend-status";
import { useBackendGate, type GatePhase } from "@/features/auth/use-backend-gate";
import { GoogleAuthButton } from "@/features/auth/google-auth-button";
import type { FormValues } from "@/features/auth/validation";
import { AuthPoster } from "@/features/auth/auth-poster";
import { BrandMark, BrandName } from "@/components/shared/brand";

export function AuthScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeInternalPath(searchParams.get("next"));
  const registered = searchParams.get("registered") === "true";
  const hasQueryError = searchParams.has("error");
  // The URL is the single source of truth for the mode (so back/forward and links work).
  const mode: AuthMode = usePathname() === AUTH_MODES.signup.path ? "signup" : "signin";
  const config = AUTH_MODES[mode];
  // From lg up the poster is a real column; below it, a decorative background (not focusable or announced).
  const posterIsColumn = useMediaQuery("(min-width: 1024px)");

  const gate = useBackendGate();
  const busy = gate.phase === "checking" || gate.phase === "waking" || gate.phase === "ready";
  const emailPhase: GatePhase = gate.action === "email" ? gate.phase : "idle";
  const googlePhase: GatePhase = gate.action === "google" ? gate.phase : "idle";
  const googleLoading = busy && gate.action === "google";

  async function handleGoogle() {
    const result = await gate.run("google", () => signInWithGoogle(nextPath));
    if (result.status === "error") toast.error(result.message);
  }

  function switchMode(next: AuthMode) {
    if (next === mode) return;
    gate.cancel();
    const query = searchParams.has("next") ? `?next=${encodeURIComponent(nextPath)}` : "";
    router.replace(`${AUTH_MODES[next].path}${query}`);
  }

  async function handleSubmit(submitMode: AuthMode, values: FormValues): Promise<AuthResult> {
    const result = await gate.run("email", () =>
      submitMode === "signin" ? signInWithEmail(values) : signUpWithEmail(values),
    );
    if (result.status === "success") router.replace(nextPath);
    return result;
  }

  const modeIndex = AUTH_MODE_ORDER.indexOf(mode);
  const notice = hasQueryError ? "Sign in could not be completed. Please try again." : "";

  return (
    <main className="relative isolate grid min-h-dvh overflow-x-clip bg-background lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <section className="relative isolate flex flex-col px-4 py-6 sm:px-8 lg:px-16 lg:py-8">
        {/* Soft colour blobs give the frosted panel something to blur, as on iOS. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -right-24 top-1/4 size-80 rounded-full bg-brand/25 blur-3xl" />
          <div className="absolute -left-24 bottom-10 size-72 rounded-full bg-primary/15 blur-3xl" />
        </div>
        <Link href="/" className="inline-flex w-fit items-center gap-2 text-xl font-bold tracking-tight text-foreground">
          <BrandMark />
          <BrandName />
        </Link>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
          <div className="glass rounded-xl border p-5 transition-shadow sm:p-8">
          <div
            role="tablist"
            aria-label="Account"
            onKeyDown={(event) =>
              handleTabListKeyDown(event, modeIndex, AUTH_MODE_ORDER.length, (i) => switchMode(AUTH_MODE_ORDER[i]))
            }
            className="mb-8 grid grid-cols-2 rounded-md border border-glass-border bg-glass-field p-1"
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
                    ? "bg-glass-raised text-foreground shadow-sm"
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
              <p className="mb-5 rounded-md border border-emerald-400/30 bg-emerald-400/10 p-3 text-sm text-emerald-200">
                Your account is ready. Sign in to continue.
              </p>
            )}
            {notice && (
              <p role="alert" className="mb-5 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                {notice}
              </p>
            )}

            <GoogleAuthButton
              loading={googleLoading}
              disabled={busy}
              phase={googlePhase}
              onClick={() => void handleGoogle()}
            />
            <div className="my-5 flex items-center gap-3" role="separator" aria-label="or">
              <Separator className="flex-1" />
              <span aria-hidden className="text-xs font-medium text-muted-foreground">OR</span>
              <Separator className="flex-1" />
            </div>

            <AuthForm mode={mode} disabled={googleLoading} phase={emailPhase} onSubmit={handleSubmit} />
            <BackendStatus phase={gate.phase} />
          </div>

          <p className="mt-8 text-center text-sm text-muted-foreground">
            {config.switchPrompt}{" "}
            <button
              type="button"
              onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
              className="rounded-md font-medium text-brand underline-offset-4 hover:underline"
            >
              {config.switchLabel}
            </button>
          </p>
          </div>
        </div>
      </section>

      {/* Last in the DOM so keyboard users reach the form first. From lg up it is the left column;
          below that it fills the page behind the form, dimmed so the glass panel stays readable. */}
      <aside
        aria-label={posterIsColumn ? "Product preview" : undefined}
        aria-hidden={posterIsColumn ? undefined : true}
        inert={!posterIsColumn}
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden lg:pointer-events-auto lg:relative lg:inset-auto lg:z-auto lg:order-first lg:min-h-screen lg:border-r lg:border-border/50"
      >
        <AuthPoster mode={mode} interactive={posterIsColumn} />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-b from-background/20 via-background/45 to-background/70 lg:hidden"
        />
      </aside>
    </main>
  );
}
