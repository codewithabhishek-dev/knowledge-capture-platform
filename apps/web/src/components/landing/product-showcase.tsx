import { Badge } from "@/components/ui/badge";
import ProductDemo from "../../app/(marketing)/components/ProductDemo";

export function ProductShowcase() {
  return (
    <div
      id="product-demo"
      className="showcase-stage relative mt-16 overflow-hidden border-y border-border/60 py-16 sm:mt-20 sm:py-20 lg:mt-24 lg:py-24"
      aria-labelledby="showcase-heading"
    >
      <div className="landing-container relative">
        <div className="mx-auto mb-9 max-w-[720px] text-center sm:mb-11">
          <Badge
            variant="outline"
            className="rounded-md border-border/80 bg-white/[0.025] px-3 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground"
          >
            Interactive preview
          </Badge>
          <h3
            id="showcase-heading"
            className="mt-4 text-[clamp(30px,4.3vw,48px)] font-semibold leading-[1.08] tracking-[-0.06em] text-foreground max-[600px]:text-[30px]"
          >
            From a useful line to a library with context.
          </h3>
          <p className="mx-auto mt-3 max-w-[590px] text-sm leading-6 text-secondary-foreground sm:text-[15px] sm:leading-7">
            Select a passage, choose where it belongs, and see how it returns alongside the page it came from.
          </p>
        </div>

        <div className="relative isolate mx-auto max-w-[1100px]">
          <div className="pointer-events-none absolute -inset-5 -z-10 rounded-md bg-primary/[0.045] blur-3xl" aria-hidden="true" />
          <ProductDemo />
        </div>
        <div className="mx-auto mt-4 flex max-w-[1100px] flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-border/50 pt-3 text-[10px] text-muted-foreground sm:text-[11px]">
          <span className="inline-flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-primary/80" aria-hidden="true" />
            A local sample; nothing is saved to your account.
          </span>
          <span>Capture persistence is in development.</span>
        </div>
      </div>
    </div>
  );
}
