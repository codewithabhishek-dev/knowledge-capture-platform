import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Reveal } from "@/components/landing/reveal";
import { Button } from "@/components/ui/button";

export function ClosingCta() {
  return (
    <section id="get-started" className="pb-20 sm:pb-24" aria-labelledby="closing-heading">
      <div className="landing-container">
        <Reveal>
          <div className="relative isolate overflow-hidden rounded-md border border-white/[0.08] bg-surface px-6 py-14 text-center shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07)] sm:py-16">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-48 bg-[radial-gradient(ellipse_at_top,rgba(189,205,167,0.13),transparent_70%)]"
              aria-hidden="true"
            />
            <h2 id="closing-heading" className="text-[clamp(28px,4vw,42px)] font-semibold leading-[1.1] tracking-[-0.05em] text-foreground">
              Start keeping what you read.
            </h2>
            <p className="mx-auto mt-3 max-w-[480px] text-sm leading-6 text-secondary-foreground sm:text-[15px]">
              Create an account now and be ready when capturing arrives.
            </p>
            <Button asChild className="mt-7 h-11 rounded-md px-5 text-sm font-medium">
              <Link href="/auth/register">
                Get started <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
