import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Reveal } from "@/components/landing/reveal";
import { SectionHeading } from "@/components/landing/section-heading";

const faqs = [
  {
    question: "What does the application do?",
    answer:
      "It is meant to save useful passages from the web with their source and organize them into personal workspaces you can return to.",
  },
  {
    question: "Is it ready to use today?",
    answer:
      "Not yet. Sign-in and connecting the browser extension work, but saving captures, workspaces and search are still in development.",
  },
  {
    question: "How does the browser extension sign in?",
    answer:
      "You approve the connection from the web application. The extension keeps its own session, and you can disconnect it from the extension or by signing out of the website.",
  },
  {
    question: "Is my data shared with other people?",
    answer:
      "Workspaces are personal. The backend checks ownership on every request, so your data is only available to your account.",
  },
  {
    question: "Does it cost anything?",
    answer: "There is no pricing yet. Plans will be announced here before anything is charged.",
  },
];

export function FaqSection() {
  return (
    <section id="faq" className="border-t border-border/55 py-20 sm:py-24" aria-labelledby="faq-heading">
      <div className="landing-container max-w-3xl">
        <SectionHeading id="faq-heading" eyebrow="FAQ" title="Questions, answered plainly." />
        <Reveal>
          <Accordion type="single" collapsible className="border-y border-border/60">
            {faqs.map(({ question, answer }) => (
              <AccordionItem key={question} value={question} className="border-border/60">
                <AccordionTrigger className="py-4 text-left text-[15px] font-medium text-foreground">
                  {question}
                </AccordionTrigger>
                <AccordionContent className="text-sm leading-6 text-secondary-foreground">{answer}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Reveal>
      </div>
    </section>
  );
}
