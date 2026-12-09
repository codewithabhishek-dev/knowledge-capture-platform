import { FolderOpen, Highlighter, RotateCcw } from "lucide-react";
import { SectionHeading } from "@/components/landing/section-heading";
import { ProductShowcase } from "@/components/landing/product-showcase";

const steps = [
  {
    number: "01",
    title: "Capture a passage",
    description: "Select the specific idea that made you pause, instead of saving one more tab.",
    Icon: Highlighter,
  },
  {
    number: "02",
    title: "Give it a home",
    description: "Choose a personal workspace for related reading, research, or technical notes.",
    Icon: FolderOpen,
  },
  {
    number: "03",
    title: "Come back with context",
    description: "Return to the saved words with their page title and original source close by.",
    Icon: RotateCcw,
  },
];

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="py-20 sm:py-24"
      aria-labelledby="workflow-heading"
    >
      <div className="landing-container grid gap-9 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16">
        <div>
          <SectionHeading
            id="workflow-heading"
            eyebrow="How it works"
            title="Keep the thought. Keep its context."
            description="A small capture should make a useful idea easier to return to, wherever you first found it."
          />
          <p className="text-[11px] leading-5 text-muted-foreground">
            Saving captures from the extension is still in development.
          </p>
        </div>

        <ol className="divide-y divide-border/60 border-y border-border/60">
          {steps.map(({ number, title, description, Icon }) => (
            <li key={number} className="group grid grid-cols-[44px_minmax(0,1fr)_28px] items-start gap-3 py-5 sm:grid-cols-[52px_minmax(0,1fr)_34px] sm:gap-4 sm:py-6">
              <span className="pt-0.5 font-mono text-[11px] tracking-wide text-muted-foreground">{number}</span>
              <div>
                <h3 className="text-[15px] font-semibold tracking-tight text-foreground sm:text-base">{title}</h3>
                <p className="mt-1.5 max-w-[470px] text-[13px] leading-6 text-secondary-foreground sm:text-sm">{description}</p>
              </div>
              <span className="grid size-8 place-items-center rounded-md border border-border/70 bg-white/[0.025] text-primary/85 transition-colors group-hover:border-primary/20 group-hover:bg-primary/[0.06] sm:size-9">
                <Icon size={16} aria-hidden="true" />
              </span>
            </li>
          ))}
        </ol>
      </div>

      <ProductShowcase />
    </section>
  );
}
