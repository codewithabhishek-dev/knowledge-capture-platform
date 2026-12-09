import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { InteractiveHeroShowcase } from "@/components/landing/interactive-hero-showcase";
import { Button } from "@/components/ui/button";

export function HeroSection() {
  return (
    <section
      id="home"
      className="marketing-hero relative isolate overflow-hidden border-b border-border/50"
      aria-labelledby="hero-title"
    >
      <div className="marketing-backdrop pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
      <div className="landing-container flex flex-col items-center pb-0 pt-32 text-center sm:pt-36 lg:pt-40">
        <p className="mb-5 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-primary/80 sm:mb-6 sm:text-[11px]">
          Your personal library for the web
        </p>
        <h1
          id="hero-title"
          className="max-w-[1050px] text-[clamp(46px,6.5vw,84px)] font-semibold leading-[0.98] tracking-[-0.075em] text-foreground max-[600px]:text-[clamp(43px,12vw,60px)]"
        >
          Capture what matters.
          <span className="mt-1 block bg-gradient-to-r from-[#f0f2eb] via-[#cdd9ba] to-[#9daa8d] bg-clip-text pb-2 font-medium text-transparent">
            Keep knowledge within reach.
          </span>
        </h1>
        <p className="mt-6 max-w-[660px] text-[15px] leading-7 text-secondary-foreground sm:mt-7 sm:text-[17px] sm:leading-8">
          Save useful ideas from anywhere on the web. Keep the original passage and source together, then organize them into personal workspaces you can return to.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 sm:mt-9">
          <Button asChild className="h-11 rounded-md px-5 text-sm font-medium shadow-[0_8px_30px_-14px_rgba(198,212,178,0.5)] transition-shadow hover:shadow-[0_10px_34px_-12px_rgba(198,212,178,0.55)] max-[400px]:w-full">
            <Link href="/auth/register">
              Get Started <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </Button>
          <Button
            variant="outline"
            asChild
            className="h-11 rounded-md border-border/80 bg-white/[0.025] px-5 text-sm text-foreground transition-colors hover:border-border hover:bg-white/[0.06] max-[400px]:w-full"
          >
            <a href="#how-it-works">
              Explore how it works <ArrowDown size={14} aria-hidden="true" />
            </a>
          </Button>
        </div>
        <p className="mt-7 text-[11px] tracking-wide text-muted-foreground sm:mt-8">
          A useful passage <span className="mx-2 text-primary/55">·</span> Its original source <span className="mx-2 text-primary/55">·</span> Your workspace
        </p>
        <div className="mt-12 w-full sm:mt-16">
          <InteractiveHeroShowcase />
        </div>
      </div>
    </section>
  );
}
