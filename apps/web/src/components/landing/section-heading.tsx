import { Badge } from "@/components/ui/badge";

export function SectionHeading({
  eyebrow,
  title,
  description,
  id,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  id?: string;
}) {
  return (
    <div className="mb-9 max-w-[620px]">
      <Badge variant="outline" className="h-auto rounded-full border-border bg-white/[0.025] px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
        {eyebrow}
      </Badge>
      <h2 id={id} className="mt-4 text-[clamp(30px,4vw,44px)] font-semibold leading-[1.08] tracking-[-0.055em] text-foreground max-[600px]:text-[30px]">
        {title}
      </h2>
      {description && <p className="mt-3 max-w-[560px] text-sm leading-6 text-secondary">{description}</p>}
    </div>
  );
}
