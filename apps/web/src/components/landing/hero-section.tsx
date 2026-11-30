import Link from "next/link";
import { ArrowDown, ArrowRight, BookmarkCheck, Globe2, Library, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

const sampleText =
  "A useful idea is easier to revisit when it keeps the context of where it came from.";

export function HeroSection() {
  return (
    <section className="marketing-hero relative isolate overflow-hidden border-b border-border/70" aria-labelledby="hero-title">
      <div className="marketing-backdrop pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
      <div className="landing-container grid min-h-[min(760px,calc(100svh-64px))] grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] items-center gap-14 py-20 max-[900px]:min-h-0 max-[900px]:grid-cols-1 max-[900px]:gap-12 max-[900px]:pb-16 max-[900px]:pt-24 max-[600px]:gap-9 max-[600px]:pb-12">
        <div className="max-w-[520px] animate-rise-in">
          <Badge variant="outline" className="h-auto gap-2 rounded-full border-primary/20 bg-primary/[0.06] px-3 py-1.5 text-[11px] font-medium text-primary">
            <Sparkles size={13} aria-hidden="true" />
            Your ideas, with their context
          </Badge>
          <h1 id="hero-title" className="mt-7 text-[clamp(48px,6.4vw,76px)] font-semibold leading-[0.98] tracking-[-0.075em] text-foreground max-[600px]:mt-5 max-[600px]:text-[clamp(43px,13vw,62px)]">
            Keep what matters.
            <span className="mt-1 block bg-gradient-to-r from-[#e7ebdf] via-[#c8d6b4] to-[#9daf89] bg-clip-text pb-2 font-medium text-transparent">
              Find it when it counts.
            </span>
          </h1>
          <p className="mt-6 max-w-[450px] text-base leading-7 text-secondary max-[600px]:mt-4 max-[600px]:text-[15px]">
            Save useful ideas and things you want to revisit from across the web. Keep the passage, its source, and the workspace where it belongs together.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3 max-[600px]:mt-6">
            <Button asChild className="h-11 rounded-lg px-5 text-sm shadow-sm shadow-primary/10 max-[380px]:w-full">
              <Link href="/auth/register">
                Get started <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </Button>
            <Button variant="outline" asChild className="h-11 rounded-lg border-border/80 bg-background/50 px-5 text-sm max-[380px]:w-full">
              <a href="#how-it-works">
                See how it works <ArrowDown size={15} aria-hidden="true" />
              </a>
            </Button>
          </div>
          <div className="mt-9 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground max-[600px]:mt-7">
            <span className="inline-flex items-center gap-2"><BookmarkCheck size={14} className="text-primary" aria-hidden="true" /> Keep the exact passage</span>
            <span className="inline-flex items-center gap-2"><Globe2 size={14} className="text-primary" aria-hidden="true" /> Keep the source attached</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[610px] animate-rise-in [animation-delay:100ms]">
          <div className="absolute -inset-8 -z-10 rounded-[40px] bg-primary/[0.055] blur-3xl" aria-hidden="true" />
          <Card className="overflow-hidden rounded-2xl border-border/80 bg-card/95 shadow-[0_34px_90px_-48px_rgba(0,0,0,0.9)]">
            <div className="flex h-11 items-center gap-2 border-b border-border/70 bg-white/[0.025] px-4">
              <span className="size-2 rounded-full bg-[#756b63]" />
              <span className="size-2 rounded-full bg-[#85816c]" />
              <span className="size-2 rounded-full bg-[#77836d]" />
              <div className="ml-3 flex min-w-0 flex-1 items-center gap-2 rounded-md border border-border/70 bg-background/75 px-3 py-1.5 text-[11px] text-muted-foreground">
                <Globe2 size={12} className="shrink-0" aria-hidden="true" />
                <span className="truncate">fieldnotes.example / good-questions</span>
              </div>
            </div>
            <CardContent className="grid grid-cols-[minmax(0,1fr)_205px] gap-6 p-6 max-[600px]:grid-cols-1 max-[600px]:gap-4 max-[600px]:p-4">
              <article className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="grid size-6 place-items-center rounded-full border border-border bg-secondary-surface font-serif text-xs text-primary">F</span>
                  FIELD NOTES <span aria-hidden="true">·</span> 6 MIN READ
                </div>
                <h2 className="mt-5 font-serif text-[25px] font-medium leading-tight tracking-[-0.04em] text-foreground max-[600px]:mt-3 max-[600px]:text-[22px]">
                  How good questions make knowledge easier to find
                </h2>
                <p className="mt-3 font-serif text-sm leading-6 text-secondary">
                  The most durable notes do more than record information. They keep the reason a passage felt worth saving.
                </p>
                <blockquote className="mt-4 rounded-lg border border-primary/20 border-l-2 border-l-primary bg-primary/[0.055] px-4 py-3 font-serif text-sm leading-6 text-foreground shadow-inner shadow-black/10">
                  “{sampleText}”
                </blockquote>
              </article>
              <aside className="self-center rounded-xl border border-border bg-background/80 p-4 shadow-lg max-[600px]:grid max-[600px]:grid-cols-[1fr_auto] max-[600px]:items-center max-[600px]:gap-3">
                <div className="flex items-center gap-2">
                  <span className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary"><Library size={15} aria-hidden="true" /></span>
                  <div><p className="text-xs font-semibold text-foreground">Save passage</p><p className="mt-0.5 text-[10px] text-muted-foreground">Choose a workspace</p></div>
                </div>
                <div className="mt-4 space-y-1.5 max-[600px]:mt-0">
                  <div className="flex items-center gap-2 rounded-md bg-secondary-surface px-2.5 py-2 text-[11px] text-foreground"><span className="text-primary">◉</span> Reading Notes</div>
                  <div className="flex items-center gap-2 px-2.5 py-2 text-[11px] text-muted-foreground"><span>◯</span> Build Notes</div>
                </div>
                <div className="mt-3 flex items-center gap-2 border-t border-border pt-3 text-[10px] text-muted-foreground max-[600px]:col-span-2 max-[600px]:mt-0">
                  <BookmarkCheck size={13} className="text-primary" aria-hidden="true" />
                  Source stays attached
                </div>
              </aside>
            </CardContent>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border/70 bg-white/[0.02] px-6 py-3 max-[600px]:px-4">
              <span className="text-[10px] text-muted-foreground">A product preview · sample content only</span>
              <span className="inline-flex items-center gap-1.5 text-[10px] text-primary"><Sparkles size={12} aria-hidden="true" /> Made for thoughtful reading</span>
            </CardHeader>
          </Card>
        </div>
      </div>
    </section>
  );
}
