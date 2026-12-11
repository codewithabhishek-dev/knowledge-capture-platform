"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { TextField } from "@/features/auth/text-field";
import { validateField } from "@/features/auth/validation";
import { requestRecoveryCode } from "@/features/auth/recovery/recovery-actions";
import { FormError } from "@/features/auth/recovery/recovery-shell";
import {
  readRecoveryRequest,
  saveRecoveryRequest,
  secondsUntilResend,
} from "@/features/auth/recovery/recovery-storage";

export const VERIFY_PATH = "/auth/verify-reset-otp";

// Same wording whether or not an account exists, so the response never reveals registration.
const SENT_MESSAGE = "If an account exists for that email, a verification code is on its way.";

export function ForgotPasswordForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const invalid = validateField("signin", "email", email);
    setFieldError(invalid);
    setError("");
    if (invalid) return;

    const address = email.trim();
    // A code sent moments ago for this address is still valid; re-sending would only burn Supabase's rate limit.
    const pending = readRecoveryRequest();
    if (pending && pending.email === address && secondsUntilResend(pending.sentAt) > 0) {
      toast.success(SENT_MESSAGE);
      router.push(VERIFY_PATH);
      return;
    }

    setSubmitting(true);
    const result = await requestRecoveryCode(address);
    setSubmitting(false);
    if (result.status === "error") {
      setError(result.message);
      return;
    }
    saveRecoveryRequest(address);
    toast.success(SENT_MESSAGE);
    router.push(VERIFY_PATH);
  }

  return (
    <>
      <FormError message={error} />
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <TextField
          id="recovery-email"
          label="Email"
          type="email"
          value={email}
          error={fieldError}
          placeholder="you@example.com"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          disabled={submitting}
          onChange={(event) => {
            setEmail(event.target.value);
            if (fieldError) setFieldError(validateField("signin", "email", event.target.value));
          }}
        />
        <Button type="submit" disabled={submitting} aria-busy={submitting} className="h-11 w-full text-sm font-semibold">
          {submitting && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {submitting ? "Sending code..." : "Send OTP"}
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted-foreground">
        <Link href="/auth/login" className="rounded-md font-medium text-brand underline-offset-4 hover:underline">
          Back to Sign In
        </Link>
      </p>
    </>
  );
}
