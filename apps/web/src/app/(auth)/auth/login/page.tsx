import { Suspense } from "react";
import { AuthScreen } from "@/features/auth/auth-screen";

export default function LoginPage() {
  return (
    <Suspense fallback={<p className="p-8 text-center">Loading sign in...</p>}>
      <AuthScreen initialMode="signin" />
    </Suspense>
  );
}
