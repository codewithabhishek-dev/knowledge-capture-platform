"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<p>Completing sign in...</p>}>
      <AuthCallbackContent />
    </Suspense>
  );
}

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const code = searchParams.get("code");
    const next = searchParams.get("next") || "/app";

    if (code) {
      const supabase = createSupabaseBrowserClient();
      supabase.auth.exchangeCodeForSession(code).then(() => {
        router.push(next);
      });
    } else {
      router.push("/auth/login?error=invalid_code");
    }
  }, [searchParams, router]);

  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      <p className="mt-4 text-zinc-600 dark:text-zinc-400">Completing sign in...</p>
    </div>
  );
}