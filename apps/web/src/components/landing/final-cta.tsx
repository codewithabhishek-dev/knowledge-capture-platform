import Link from "next/link";
import { ArrowRight, BookmarkCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function FinalCTA() {
  return (
    <section className="landing-container pb-16 max-[600px]:pb-10">
      <Card className="relative overflow-hidden rounded-2xl border-border/80 bg-card/80 shadow-[0_24px_80px_-52px_rgba(189,205,167,0.28)]">
        <div className="pointer-events-none absolute inset-y-0 right-0 w-[42%] bg-[radial-gradient(ellipse_at_right,rgba(189,205,167,0.10),transparent_70%)]" aria-hidden="true" />
        <CardContent className="relative flex items-center justify-between gap-8 px-9 py-10 max-[700px]:flex-col max-[700px]:items-start max-[700px]:px-6 max-[600px]:gap-5 max-[600px]:px-5 max-[600px]:py-7">
          <div className="max-w-[650px]">
            <p className="flex items-center gap-2 text-xs font-medium text-primary"><BookmarkCheck size={14} aria-hidden="true" /> MAKE ROOM FOR WHAT MATTERS</p>
            <h2 className="mt-3 text-[clamp(26px,3.5vw,38px)] font-semibold leading-tight tracking-[-0.05em] text-foreground">Stop losing the useful things you find online.</h2>
            <p className="mt-3 max-w-[500px] text-sm leading-6 text-secondary">Start building your personal knowledge space, one useful capture at a time.</p>
          </div>
          <Button asChild className="h-11 shrink-0 rounded-lg px-5">
            <Link href="/auth/register">Create an account <ArrowRight size={15} aria-hidden="true" /></Link>
          </Button>
        </CardContent>
      </Card>
    </section>
  );
}
