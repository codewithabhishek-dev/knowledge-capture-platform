import type { ReactNode } from "react";
import { FolderOpen, Highlighter, Link2, Search, type LucideIcon } from "lucide-react";
import { Reveal } from "@/components/landing/reveal";
import { SectionHeading } from "@/components/landing/section-heading";
import { cn } from "@/lib/utils";

type Feature = {
  title: string;
  description: string;
  Icon: LucideIcon;
  status: "Available" | "In development";
  span: string;
  detail: ReactNode;
};

const chip = "rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground";

const features: Feature[] = [
  {
    title: "Capture the exact passage",
    description: "Select the words that matter on any page instead of saving the whole tab.",
    Icon: Highlighter,
    status: "In development",
    span: "lg:col-span-7",
    detail: (
      <p className="rounded-md border border-white/[0.08] bg-black/20 p-3 text-[13px] leading-6 text-secondary-foreground">
        A useful idea is easier to revisit when{" "}
        <mark className="rounded-md bg-primary/25 px-0.5 text-foreground">it keeps the context it came from.</mark>
      </p>
    ),
  },
  {
    title: "Source always attached",
    description: "Every capture keeps its page title and original link beside the text.",
    Icon: Link2,
    status: "In development",
    span: "lg:col-span-5",
    detail: (
      <p className="flex items-center gap-2 rounded-md border border-white/[0.08] bg-black/20 p-3 font-mono text-[11px] text-muted-foreground">
        <Link2 size={12} className="text-primary" aria-hidden="true" /> fieldnotes.example / context
      </p>
    ),
  },
  {
    title: "Personal workspaces",
    description: "Group related reading and research in spaces shaped around what you are learning.",
    Icon: FolderOpen,
    status: "In development",
    span: "lg:col-span-5",
    detail: (
      <div className="flex flex-wrap gap-1.5">
        {["Research", "Product", "Engineering notes"].map((name) => (
          <span key={name} className={chip}>{name}</span>
        ))}
      </div>
    ),
  },
  {
    title: "Find it again",
    description: "Search across what you saved to bring an idea back with its source.",
    Icon: Search,
    status: "In development",
    span: "lg:col-span-7",
    detail: (
      <div className="flex items-center gap-2 rounded-md border border-white/[0.08] bg-black/20 px-3 py-2 text-[13px] text-muted-foreground">
        <Search size={13} aria-hidden="true" /> Search your captures
      </div>
    ),
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="py-20 sm:py-24" aria-labelledby="features-heading">
      <div className="landing-container">
        <SectionHeading
          id="features-heading"
          eyebrow="Features"
          title="Everything a saved idea needs."
          description="Account sign-in and the browser extension connection work today. Saving, organizing and search are being built."
        />
        <ul className="grid gap-4 lg:grid-cols-12">
          {features.map(({ title, description, Icon, status, span, detail }, index) => (
            <li key={title} className={cn("flex", span)}>
              <Reveal className="flex-1" delay={index * 0.06}>
                <article className="flex h-full flex-col gap-5 rounded-md border border-white/[0.08] bg-surface p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07)] transition-colors hover:border-white/[0.16]">
                  <div className="flex items-start justify-between">
                    <span className="grid size-9 place-items-center rounded-md border border-primary/20 bg-primary/[0.08] text-primary">
                      <Icon size={17} aria-hidden="true" />
                    </span>
                    <span className="text-[10px] uppercase tracking-[0.14em] text-subtle">{status}</span>
                  </div>
                  <div>
                    <h3 className="text-base font-semibold tracking-tight text-foreground">{title}</h3>
                    <p className="mt-1.5 text-sm leading-6 text-secondary-foreground">{description}</p>
                  </div>
                  <div className="mt-auto">{detail}</div>
                </article>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
