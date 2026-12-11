import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/features/auth/recovery/forgot-password-form";
import { RecoveryShell } from "@/features/auth/recovery/recovery-shell";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <RecoveryShell
      heading="Forgot your password?"
      description="No worries. Enter your registered email address and we'll send you a verification code to reset your password."
    >
      <ForgotPasswordForm />
    </RecoveryShell>
  );
}
