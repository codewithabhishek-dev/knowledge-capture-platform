import type { Metadata } from "next";
import { RecoveryShell } from "@/features/auth/recovery/recovery-shell";
import { ResetPasswordForm } from "@/features/auth/recovery/reset-password-form";

export const metadata: Metadata = { title: "Create a new password" };

export default function ResetPasswordPage() {
  return (
    <RecoveryShell
      heading="Create a new password"
      description="Choose a strong password that you haven't used before."
    >
      <ResetPasswordForm />
    </RecoveryShell>
  );
}
