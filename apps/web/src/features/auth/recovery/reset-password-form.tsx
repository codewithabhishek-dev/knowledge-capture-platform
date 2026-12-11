"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/features/auth/password-field";
import { PasswordStrength } from "@/features/auth/password-strength";
import { validateField } from "@/features/auth/validation";
import { hasRecoverySession, updatePassword } from "@/features/auth/recovery/recovery-actions";
import { FormError } from "@/features/auth/recovery/recovery-shell";
import { clearRecoveryRequest } from "@/features/auth/recovery/recovery-storage";

type SessionCheck = "checking" | "ready";

export function validateNewPassword(password: string, confirmation: string) {
  // Sign-up rules apply: this is the same "choose a password" decision.
  return {
    password: validateField("signup", "password", password),
    confirmation: confirmation ? (confirmation === password ? undefined : "Passwords do not match.") : "Confirm your password.",
  };
}

export function ResetPasswordForm() {
  const router = useRouter();
  const [check, setCheck] = useState<SessionCheck>("checking");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errors, setErrors] = useState<ReturnType<typeof validateNewPassword>>({
    password: undefined,
    confirmation: undefined,
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    void hasRecoverySession().then((valid) => {
      if (!active) return;
      if (valid) {
        setCheck("ready");
        return;
      }
      toast.error("Your recovery session is missing or has expired. Please start again.");
      router.replace("/auth/forgot-password");
    });
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const found = validateNewPassword(password, confirmation);
    setErrors(found);
    setError("");
    if (found.password || found.confirmation) return;

    setSubmitting(true);
    const result = await updatePassword(password);
    if (result.status === "error") {
      setSubmitting(false);
      setError(result.message);
      return;
    }
    clearRecoveryRequest();
    toast.success("Your password has been updated.");
    router.replace("/app");
  }

  if (check === "checking") {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Checking your recovery session...
      </p>
    );
  }

  return (
    <>
      <FormError message={error} />
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <PasswordField
            id="recovery-password"
            label="New password"
            value={password}
            error={errors.password}
            autoComplete="new-password"
            placeholder="At least 8 characters"
            disabled={submitting}
            describedBy="recovery-password-strength"
            onChange={(event) => setPassword(event.target.value)}
          />
          <PasswordStrength id="recovery-password-strength" password={password} />
        </div>
        <PasswordField
          id="recovery-confirm-password"
          label="Confirm password"
          value={confirmation}
          error={errors.confirmation}
          autoComplete="new-password"
          disabled={submitting}
          onChange={(event) => setConfirmation(event.target.value)}
        />
        <Button type="submit" disabled={submitting} aria-busy={submitting} className="h-11 w-full text-sm font-semibold">
          {submitting && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {submitting ? "Resetting..." : "Reset Password"}
        </Button>
      </form>
    </>
  );
}
