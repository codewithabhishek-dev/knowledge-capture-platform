"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  RECOVERY_CODE_LENGTH,
  requestRecoveryCode,
  verifyRecoveryCode,
} from "@/features/auth/recovery/recovery-actions";
import { OtpInput } from "@/features/auth/recovery/otp-input";
import { FormError } from "@/features/auth/recovery/recovery-shell";
import {
  maskEmail,
  saveRecoveryRequest,
  secondsUntilResend,
  useRecoveryRequest,
} from "@/features/auth/recovery/recovery-storage";

const noopSubscribe = () => () => {};

/** Ticks once a second while `active`, so the resend countdown re-renders. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

export function VerifyOtpForm() {
  const router = useRouter();
  const request = useRecoveryRequest();
  // The stored request is unknown during hydration, so only a hydrated page may call it missing.
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const now = useNow(Boolean(request));

  const cooldown = request ? secondsUntilResend(request.sentAt, now) : 0;

  useEffect(() => {
    if (hydrated && !request) router.replace("/auth/forgot-password");
  }, [hydrated, request, router]);

  if (!request) return null;
  const { email } = request;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (verifying) return;
    if (code.length !== RECOVERY_CODE_LENGTH) {
      setError(`Enter the ${RECOVERY_CODE_LENGTH}-digit code from your email.`);
      return;
    }

    setError("");
    setVerifying(true);
    const result = await verifyRecoveryCode(email, code);
    if (result.status === "error") {
      setVerifying(false);
      setError(result.message);
      return;
    }
    // The page unmounts on navigation, so `verifying` stays true and blocks a second submit.
    router.replace("/auth/reset-password");
  }

  async function handleResend() {
    if (resending || cooldown > 0) return;
    setError("");
    setResending(true);
    const result = await requestRecoveryCode(email);
    setResending(false);
    if (result.status === "error") {
      setError(result.message);
      return;
    }
    saveRecoveryRequest(email);
    setCode("");
    toast.success("A new verification code has been sent.");
  }

  return (
    <>
      <p className="-mt-4 mb-6 text-sm font-medium text-foreground">{maskEmail(email)}</p>
      <FormError message={error} />
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <OtpInput
          value={code}
          onChange={(next) => {
            setCode(next);
            if (error) setError("");
          }}
          disabled={verifying}
          invalid={Boolean(error)}
        />
        <Button type="submit" disabled={verifying} aria-busy={verifying} className="h-11 w-full text-sm font-semibold">
          {verifying && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {verifying ? "Verifying..." : "Verify OTP"}
        </Button>
      </form>

      <div className="mt-6 flex items-center justify-between gap-3 text-sm">
        <Button
          type="button"
          variant="link"
          onClick={handleResend}
          disabled={resending || verifying || cooldown > 0}
          className="h-auto p-0 text-brand"
        >
          {resending ? "Sending..." : "Resend OTP"}
        </Button>
        {cooldown > 0 && (
          <span role="timer" aria-live="off" className="text-muted-foreground">
            Resend available in {cooldown}s
          </span>
        )}
      </div>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        <Link
          href="/auth/forgot-password"
          className="rounded-md font-medium text-brand underline-offset-4 hover:underline"
        >
          Use a different email
        </Link>
      </p>
    </>
  );
}
