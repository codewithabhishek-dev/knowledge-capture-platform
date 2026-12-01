"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type AuthenticatedUser = {
  id: string;
  email: string | null;
};

export default function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let active = true;
    const next = pathname.startsWith("/app") ? pathname : "/app";
    const loginPath = `/auth/login?next=${encodeURIComponent(next)}`;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error || !data.session) {
        setUser(null);
        setLoading(false);
        router.replace(loginPath);
        return;
      }
      setUser({
        id: data.session.user.id,
        email: data.session.user.email ?? null,
      });
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setUser(null);
      setLoading(false);
      router.replace(loginPath);
    });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session) {
        setUser({ id: session.user.id, email: session.user.email ?? null });
        setLoading(false);
      } else if (event === "SIGNED_OUT") {
        setUser(null);
        setLoading(false);
        router.replace(loginPath);
      }
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [pathname, router]);

  const handleSignOut = async () => {
    setSigningOut(true);
    setSignOutError("");
    try {
      const { error } = await createSupabaseBrowserClient().auth.signOut();
      if (error) {
        setSignOutError("We could not sign you out. Please try again.");
        return;
      }
      router.replace("/");
    } catch {
      setSignOutError("We could not reach the sign-in service. Please try again.");
    } finally {
      setSigningOut(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center" role="status" aria-live="polite">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600" />
        <span className="sr-only">Checking your session...</span>
      </div>
    );
  }

  if (!user) return null;

  const navigation = [
    { name: "Workspace", href: "/app/workspace" },
    { name: "Search", href: "/app/search" },
    { name: "Settings", href: "/app/settings" },
  ];

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-zinc-50 dark:bg-zinc-950">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <nav className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8" aria-label="Main navigation">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center gap-8">
              <Link href="/app" className="text-xl font-semibold text-zinc-900 dark:text-white">
                Knowledge Capture
              </Link>
              <div className="hidden md:flex md:gap-6">
                {navigation.map((item) => (
                  <Link
                    key={item.name}
                    href={item.href}
                    aria-current={pathname === item.href ? "page" : undefined}
                    className={`text-sm font-medium transition-colors ${
                      pathname === item.href
                        ? "text-blue-600 dark:text-blue-400"
                        : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                    }`}
                  >
                    {item.name}
                  </Link>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-zinc-600 dark:text-zinc-400">{user.email}</span>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
              >
                {signingOut ? "Signing out..." : "Sign out"}
              </button>
            </div>
          </div>
        </nav>
      </header>
      <main className="flex-1">
        {signOutError && <p role="alert" className="mx-auto max-w-7xl px-4 pt-4 text-sm text-red-700 dark:text-red-300">{signOutError}</p>}
        {children}
      </main>
    </div>
  );
}
