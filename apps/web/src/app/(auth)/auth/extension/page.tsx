"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  extensionAuthorizationPath,
  extensionAuthorizationRequest,
  isExpectedExtensionCallback,
  validateExtensionAuthorization,
} from "@/lib/auth-navigation";
import { BookOpen, PenLine } from "lucide-react";
import { AuthorizationShell } from "@/features/extension/authorization-shell";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { BrandLoader, BrandMark } from "@/components/shared/brand";

export default function ExtensionAuthorizationPage() {
  return (
    <Suspense fallback={<AuthorizationStatus text="Preparing extension authorization..." />}>
      <ExtensionAuthorizationRoute />
    </Suspense>
  );
}

function ExtensionAuthorizationRoute() {
  const searchParams = useSearchParams();
  const serializedParams = searchParams.toString();
  return <ExtensionAuthorizationContent key={serializedParams} serializedParams={serializedParams} />;
}

function ExtensionAuthorizationContent({ serializedParams }: { serializedParams: string }) {
  const params = new URLSearchParams(serializedParams);
  const validationError = validateExtensionAuthorization(params);
  const request = validationError ? null : extensionAuthorizationRequest(params);
  const requestedScopes = new Set(request?.scope.split(/\s+/) ?? []);
  const scopeError = [...requestedScopes].some(
    (scope) => !["capture:read", "capture:write"].includes(scope),
  )
    ? "This extension requested permissions the platform does not support."
    : "";
  const requestError = validationError ?? scopeError;
  const hasRequest = request !== null;
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(!requestError);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (requestError || !hasRequest) return;

    const supabase = createSupabaseBrowserClient();
    let active = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) {
        setError("We could not check your sign-in status. Please reload and try again.");
      } else {
        setUserEmail(data.session?.user.email ?? null);
      }
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setError("We could not check your sign-in status. Please reload and try again.");
      setLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUserEmail(session?.user.email ?? null);
      setLoading(false);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [hasRequest, requestError, serializedParams]);

  const submitDecision = async (decision: "approve" | "deny") => {
    if (!request) return;
    setSubmitting(true);
    setError("");

    try {
      const { data, error: sessionError } = await createSupabaseBrowserClient().auth.getSession();
      const accessToken = data.session?.access_token;
      if (sessionError || !accessToken) {
        setUserEmail(null);
        setError("Your website session expired. Sign in again to continue.");
        setSubmitting(false);
        return;
      }

      const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";
      const response = await fetch(`${apiBase}/extension/${decision === "approve" ? "authorize" : "deny"}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(
          decision === "approve"
            ? request
            : {
                client_id: request.client_id,
                redirect_uri: request.redirect_uri,
                state: request.state,
              },
        ),
      });
      const responseBody = (await response.json()) as {
        authorization_code?: string;
        detail?: string;
        redirect_url?: string;
      };

      if (!response.ok || !responseBody.redirect_url) {
        setError(responseBody.detail ?? "The extension could not be authorized. Please try again.");
        setSubmitting(false);
        return;
      }

      if (
        !isExpectedExtensionCallback(
          responseBody.redirect_url,
          request.redirect_uri,
          request.state,
        )
      ) {
        setError("The authorization server returned an unexpected extension callback.");
        setSubmitting(false);
        return;
      }

      const callback = new URL(responseBody.redirect_url);
      if (decision === "approve" && !callback.searchParams.get("code")) {
        setError("The authorization server did not return an authorization code.");
        setSubmitting(false);
        return;
      }
      if (
        decision === "approve" &&
        (callback.searchParams.getAll("code").length !== 1 ||
          callback.searchParams.get("code") !== responseBody.authorization_code)
      ) {
        setError("The authorization server returned an invalid authorization code.");
        setSubmitting(false);
        return;
      }
      if (decision === "deny" && callback.searchParams.get("error") !== "access_denied") {
        setError("The authorization server returned an invalid denial response.");
        setSubmitting(false);
        return;
      }

      window.location.assign(responseBody.redirect_url);
    } catch {
      setError("We could not reach the authorization server. Check your connection and try again.");
      setSubmitting(false);
    }
  };

  const next = extensionAuthorizationPath(params);

  if (loading && !requestError) return <AuthorizationStatus text="Checking your account..." />;

  return (
    <AuthorizationShell>
      <div className="mb-6 flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-[0.9rem] bg-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]">
          <BrandMark className="size-7" />
        </span>
        <div>
          <p className="text-xs font-medium tracking-wide text-white/60">Knowledge Capture</p>
          <h1 className="text-xl font-semibold tracking-tight">Connect the browser extension</h1>
        </div>
      </div>

      {(error || requestError) && (
        <p role="alert" className="mb-5 rounded-xl border border-red-400/30 bg-red-500/15 p-3 text-sm text-red-100">
          {error || requestError}
        </p>
      )}

      {!request ? (
        <p className="text-sm text-white/70">
          This authorization request is invalid. Close this page and start again from the extension.
        </p>
      ) : !userEmail ? (
        <div>
          <p className="mb-5 text-sm text-white/70">Sign in to review the extension&apos;s access request.</p>
          <div className="flex flex-wrap gap-3">
            <Link href={`/auth/login?next=${encodeURIComponent(next)}`} className={primaryButton}>
              Sign in
            </Link>
            <Link href={`/auth/register?next=${encodeURIComponent(next)}`} className={glassButton}>
              Create account
            </Link>
          </div>
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm text-white/70">
            <strong className="font-semibold text-white">Knowledge Capture Extension</strong> wants permission to use
            your account.
          </p>
          <ul className="mb-5 divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06]">
            {requestedScopes.has("capture:read") && (
              <li className="flex items-center gap-3 px-4 py-3 text-sm">
                <BookOpen className="size-4 shrink-0 text-white/70" aria-hidden="true" />
                Access your capture account and session.
              </li>
            )}
            {requestedScopes.has("capture:write") && (
              <li className="flex items-center gap-3 px-4 py-3 text-sm">
                <PenLine className="size-4 shrink-0 text-white/70" aria-hidden="true" />
                Save captures to your Knowledge Capture workspace.
              </li>
            )}
          </ul>
          <p className="mb-6 text-xs leading-relaxed text-white/55">
            Signed in as <span className="text-white/80">{userEmail}</span>. This extension connection has its own
            session; signing out of the website will not disconnect it.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" disabled={submitting} onClick={() => void submitDecision("deny")} className={glassButton}>
              Deny
            </button>
            <button type="button" disabled={submitting} onClick={() => void submitDecision("approve")} className={primaryButton}>
              {submitting ? "Connecting..." : "Allow access"}
            </button>
          </div>
        </>
      )}
    </AuthorizationShell>
  );
}

// Pill-shaped actions like iOS sheets: a solid white primary and a frosted secondary.
const buttonBase =
  "inline-flex h-11 items-center justify-center rounded-full px-5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:pointer-events-none disabled:opacity-50";
const primaryButton = `${buttonBase} bg-white text-zinc-900 hover:bg-white/90`;
const glassButton = `${buttonBase} border border-white/20 bg-white/10 text-white hover:bg-white/20`;

function AuthorizationStatus({ text }: { text: string }) {
  return (
    <AuthorizationShell className="text-center" >
      <BrandLoader message={text} className="p-0 text-white/70" />
    </AuthorizationShell>
  );
}
