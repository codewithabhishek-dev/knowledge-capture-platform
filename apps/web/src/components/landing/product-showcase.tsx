import { BookmarkCheck, ExternalLink, FolderTree, MousePointer2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import ProductDemo from "../../app/(marketing)/components/ProductDemo";

const moments = [
  { title: "Choose a passage", text: "Select the sample excerpt that feels worth keeping.", Icon: MousePointer2 },
  { title: "Choose its home", text: "Pick a workspace and keep related ideas together.", Icon: FolderTree },
  { title: "Return with context", text: "See the passage beside its source in a sample library.", Icon: BookmarkCheck },
];

export function ProductShowcase() {
  return (
    <section id="product-demo" className="border-y border-border/70 bg-white/[0.015] py-24 max-[600px]:py-16" aria-labelledby="showcase-heading">
      <div className="landing-container">
        <div className="mb-9 flex items-end justify-between gap-8 max-[760px]:flex-col max-[760px]:items-start max-[760px]:gap-4">
          <div className="max-w-[620px]">
            <Badge variant="outline" className="h-auto rounded-full border-border bg-white/[0.025] px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Interactive preview</Badge>
            <h2 id="showcase-heading" className="mt-4 text-[clamp(30px,4vw,44px)] font-semibold leading-[1.08] tracking-[-0.055em] text-foreground max-[600px]:text-[30px]">From a useful line to a place you can find again.</h2>
          </div>
          <p className="max-w-[350px] pb-1 text-sm leading-6 text-secondary">Try the sample workflow. It runs in this page only and does not save anything to your account.</p>
        </div>
        <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(220px,0.5fr)] items-center gap-8 max-[900px]:grid-cols-1 max-[900px]:gap-6">
          <ProductDemo />
          <Card className="rounded-xl border-border/80 bg-card/60">
            <CardContent className="grid gap-0 px-5 py-5 min-[601px]:max-[900px]:grid-cols-3 min-[601px]:max-[900px]:gap-4 max-[600px]:grid-cols-1 max-[600px]:gap-0 max-[600px]:px-4">
            <p className="mb-2 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground max-[900px]:col-span-3">The capture loop</p>
            {moments.map(({ title, text, Icon }, index) => (
              <div key={title}>
                {index > 0 && <Separator className="my-4 bg-border/70 max-[900px]:hidden" />}
                <div className="flex gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/[0.08] text-primary"><Icon size={15} aria-hidden="true" /></span>
                  <div><h3 className="text-sm font-semibold text-foreground">{title}</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">{text}</p></div>
                </div>
              </div>
            ))}
            <p className="mt-5 flex items-start gap-2 border-t border-border/70 pt-4 text-[11px] leading-5 text-muted-foreground max-[900px]:col-span-3 max-[600px]:mt-4">
              <ExternalLink size={13} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
              The preview uses sample text and browser-only state; persistent capture saving is still in development.
            </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
