import { Bookmark, FolderOpen, Globe2 } from "lucide-react";
import { SectionHeading } from "@/components/landing/section-heading";

const ideas = [
  {
    title: "Save the useful part",
    description: "Keep a passage that matters instead of adding another tab to a long reading list.",
    Icon: Bookmark,
  },
  {
    title: "Keep where it came from",
    description: "Keep the original page and title with the text, so the source stays close by.",
    Icon: Globe2,
  },
  {
    title: "Make it yours",
    description: "Collect ideas in personal workspaces shaped around what you are learning or building.",
    Icon: FolderOpen,
  },
];

export function ProductAbout() {
  return (
    <section
      id="about"
      className="border-y border-border/55 bg-white/[0.012] py-20 sm:py-24"
      aria-labelledby="about-heading"
    >
      <div className="landing-container">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-end lg:gap-16">
          <SectionHeading
            id="about-heading"
            eyebrow="What this product is about"
            title="A home for the ideas you find along the way."
          />
          <p className="mb-9 max-w-[590px] text-sm leading-7 text-secondary-foreground sm:text-base sm:leading-8">
            Knowledge Capture helps you keep useful text from the web with its source, organize it into personal workspaces, and return to it when you need the context again.
          </p>
        </div>

        <div className="grid border-y border-border/60 sm:grid-cols-3 sm:divide-x sm:divide-border/60">
          {ideas.map(({ title, description, Icon }, index) => (
            <article
              key={title}
              className={`py-5 sm:px-6 sm:py-7 ${index > 0 ? "border-t border-border/60 sm:border-t-0" : "sm:pl-0"} ${index === ideas.length - 1 ? "sm:pr-0" : ""}`}
            >
              <span className="mb-5 grid size-9 place-items-center rounded-md border border-primary/15 bg-primary/[0.055] text-primary">
                <Icon size={17} aria-hidden="true" />
              </span>
              <h3 className="text-sm font-semibold tracking-tight text-foreground sm:text-[15px]">{title}</h3>
              <p className="mt-2 max-w-[310px] text-[13px] leading-6 text-secondary-foreground">{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
