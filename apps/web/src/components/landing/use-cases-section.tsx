import { BookOpen, BriefcaseBusiness, Code2, FlaskConical, PanelsTopLeft } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionHeading } from "@/components/landing/section-heading";

const useCases = [
  { title: "Developers", description: "Keep a useful API explanation, debugging insight, or implementation note close to its source.", Icon: Code2 },
  { title: "Students", description: "Collect passages from readings and course material while keeping the original reference nearby.", Icon: BookOpen },
  { title: "Researchers", description: "Build a trail of papers, articles, and observations around a question you are exploring.", Icon: FlaskConical },
  { title: "Professionals", description: "Save examples, industry notes, and practical ideas to revisit between projects.", Icon: BriefcaseBusiness },
  { title: "Curious readers", description: "Keep the small details from browsing that you know you will want to think about again.", Icon: PanelsTopLeft },
];

export function UseCasesSection() {
  return (
    <section id="use-cases" className="landing-container py-24 max-[600px]:py-16" aria-labelledby="use-cases-heading">
      <SectionHeading
        id="use-cases-heading"
        eyebrow="A place for your open loops"
        title="Useful wherever curiosity takes you."
        description="Different work, same small habit: keep the part worth returning to, along with where it came from."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {useCases.map(({ title, description, Icon }) => (
          <Card key={title} className="rounded-xl border-border/80 bg-card/60">
            <CardHeader className="flex-row items-center gap-3 space-y-0 pb-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary-surface text-primary"><Icon size={17} aria-hidden="true" /></span>
              <CardTitle className="text-sm font-semibold">{title}</CardTitle>
            </CardHeader>
            <CardContent><p className="text-sm leading-6 text-secondary">{description}</p></CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
