import type { ReactNode } from "react";
import Link from "next/link";
import { BrandMark, BrandName } from "@/components/shared/brand";

interface RecoveryShellProps {
  heading: string;
  description: ReactNode;
  children: ReactNode;
}

/**
 * Frame shared by the three recovery pages. It reuses the sign-in screen's page background, colour
 * blobs, wordmark and glass panel, minus the product poster (a recovery step needs no marketing).
 */
export function RecoveryShell({ heading, description, children }: RecoveryShellProps) {
  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-x-clip bg-background px-4 py-6 sm:px-8 lg:px-16 lg:py-8">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -right-24 top-1/4 size-80 rounded-full bg-brand/25 blur-3xl" />
        <div className="absolute -left-24 bottom-10 size-72 rounded-full bg-primary/15 blur-3xl" />
      </div>
      <Link href="/" className="inline-flex w-fit items-center gap-2 text-xl font-bold tracking-tight text-foreground">
        <BrandMark />
        <BrandName />
      </Link>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
        <div className="glass rounded-xl border p-5 sm:p-8">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">{heading}</h1>
          <p className="mt-2 mb-7 text-sm leading-relaxed text-muted-foreground">{description}</p>
          {children}
        </div>
      </div>
    </main>
  );
}

export function FormError({ message }: { message: string }) {
  return (
    <div aria-live="polite" role="alert">
      {message && (
        <p className="mb-5 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {message}
        </p>
      )}
    </div>
  );
}
