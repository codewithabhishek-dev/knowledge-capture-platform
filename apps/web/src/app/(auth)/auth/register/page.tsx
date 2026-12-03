import { Suspense } from "react";
import { AuthScreen } from "@/features/auth/auth-screen";

export default function RegisterPage() {
  return (
    <Suspense fallback={<p className="p-8 text-center">Loading registration...</p>}>
      <AuthScreen initialMode="signup" />
    </Suspense>
  );
}
