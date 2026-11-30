import { ArrowDownRight, ArrowUpRight, FolderPlus, Highlighter } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionHeading } from "@/components/landing/section-heading";

const steps = [
  {
    number: "01",
    title: "Capture",
    description: "Select the useful passage instead of saving another tab you may never reopen.",
    Icon: Highlighter,
  },
  {
    number: "02",
    title: "Organize",
    description: "Give it a workspace so related ideas can live together.",
    Icon: FolderPlus,
  },
  {
    number: "03",
    title: "Revisit",
    description: "Return to the passage with its original page and surrounding context.",
    Icon: ArrowUpRight,
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="landing-container py-24 max-[600px]:py-16" aria-labelledby="workflow-heading">
      <SectionHeading
        id="workflow-heading"
        eyebrow="A calmer way to keep context"
        title="Three small steps. A library that grows with you."
        description="The experience is built around the moment an idea feels worth keeping, and making that moment easy to find later."
      />
      <div className="grid gap-4 md:grid-cols-3">
        {steps.map(({ number, title, description, Icon }, index) => (
          <Card key={number} className="relative min-h-[220px] rounded-xl border-border/80 bg-card/75 transition-colors hover:border-primary/25 hover:bg-card">
            <CardHeader>
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-muted-foreground">{number}</span>
                <span className="grid size-10 place-items-center rounded-xl border border-primary/15 bg-primary/[0.07] text-primary"><Icon size={18} aria-hidden="true" /></span>
              </div>
              <CardTitle className="pt-3 text-lg font-semibold tracking-tight">{title}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-6 text-secondary">{description}</p>
            </CardContent>
            {index < steps.length - 1 && <ArrowDownRight className="absolute -right-3 top-1/2 z-10 hidden size-5 text-primary/50 md:block" aria-hidden="true" />}
          </Card>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">Capture-to-workspace saving is shown as a local preview while the persistent capture API is being built.</p>
    </section>
  );
}
