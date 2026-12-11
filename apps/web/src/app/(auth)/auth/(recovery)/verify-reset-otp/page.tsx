import type { Metadata } from "next";
import { RecoveryShell } from "@/features/auth/recovery/recovery-shell";
import { VerifyOtpForm } from "@/features/auth/recovery/verify-otp-form";

export const metadata: Metadata = { title: "Verify your email" };

export default function VerifyResetOtpPage() {
  return (
    <RecoveryShell heading="Verify your email" description="We've sent a verification code to your email address.">
      <VerifyOtpForm />
    </RecoveryShell>
  );
}
