import { ArrowRight, Bookmark, FolderOpen, Link2, Puzzle, Search, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionHeading } from "@/components/landing/section-heading";

const features = [
  {
    title: "Passage-first capture",
    description: "Keep the exact thought that stood out, rather than only its tab or title.",
    status: "In development",
    Icon: Bookmark,
  },
  {
    title: "Chrome extension",
    description: "Connect the extension to your account with an explicit sign-in and approval step.",
    status: "Connection ready",
    Icon: Puzzle,
  },
  {
    title: "Personal workspaces",
    description: "Give related research, reading notes, and technical references a place of their own.",
    status: "Workspace foundation",
    Icon: FolderOpen,
  },
  {
    title: "Source stays attached",
    description: "A saved passage is meant to retain the page it came from so you can return to the original context.",
    status: "In development",
    Icon: Link2,
  },
  {
    title: "Search and retrieval",
    description: "Find old notes by what you remember, even when you have forgotten where you saw them.",
    status: "Planned",
    Icon: Search,
  },
  {
    title: "AI-assisted organization",
    description: "Automatic suggestions for grouping and tagging are a future idea, not a current feature.",
    status: "Future idea",
    Icon: Sparkles,
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="border-y border-border/70 bg-white/[0.015] py-24 max-[600px]:py-16" aria-labelledby="features-heading">
      <div className="landing-container">
        <SectionHeading
          id="features-heading"
          eyebrow="Designed for useful ideas"
          title="The details that make a saved thought useful."
          description="The account and workspace foundation is in place. Capture persistence and search are still being developed, so their status is labeled clearly."
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ title, description, status, Icon }) => (
            <Card key={title} className="rounded-xl border-border/80 bg-card/65 transition-all duration-200 hover:-translate-y-0.5 hover:border-border hover:bg-card">
              <CardHeader className="pb-3">
                <div className="mb-3 grid size-9 place-items-center rounded-lg border border-border bg-background text-primary"><Icon size={17} aria-hidden="true" /></div>
                <div className="flex items-start justify-between gap-3">
                  <CardTitle className="text-[15px] font-semibold">{title}</CardTitle>
                  <Badge variant="outline" className="h-auto shrink-0 rounded-full border-border/80 px-2 py-0.5 text-[9px] font-medium text-muted-foreground">{status}</Badge>
                </div>
              </CardHeader>
              <CardContent><p className="text-sm leading-6 text-secondary">{description}</p></CardContent>
            </Card>
          ))}
        </div>
        <a href="#product-demo" className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-primary transition-colors hover:text-foreground">
          Try the local preview <ArrowRight size={15} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
