"use client";

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { SectionHeading } from "@/components/landing/section-heading";

const questions = [
  {
    question: "What is Knowledge Capture?",
    answer: "It is a personal library for useful passages and the web pages they came from. The current site includes the account and workspace foundation plus a local interactive preview of the capture flow.",
  },
  {
    question: "How does the Chrome extension work?",
    answer: "The extension can connect to your account through the website's sign-in and approval flow. Saving captures from the extension is not available yet; the capture API is still being built.",
  },
  {
    question: "Where are my captures stored?",
    answer: "The preview on this landing page uses temporary browser state and sends no data. Persistent capture storage is not connected end to end yet. The database model is in place for the planned feature.",
  },
  {
    question: "Can I organize captures into workspaces?",
    answer: "Personal workspaces are part of the current app foundation. The landing page preview demonstrates how choosing a workspace will work; saving preview captures does not create account data.",
  },
  {
    question: "Can I save content from different websites?",
    answer: "The product is designed to keep a passage with its original page URL. Cross-site capture will be available when persistent capture saving is implemented.",
  },
  {
    question: "Is AI organization available?",
    answer: "No. AI-assisted grouping or tagging is a future idea and is not part of the current product.",
  },
];

export function FAQSection() {
  return (
    <section id="faq" className="landing-container grid grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] gap-16 py-24 max-[850px]:grid-cols-1 max-[850px]:gap-8 max-[600px]:py-16" aria-labelledby="faq-heading">
      <SectionHeading
        id="faq-heading"
        eyebrow="Good to know"
        title="A few clear answers."
        description="Here is what is available now, what the preview demonstrates, and what is still on the roadmap."
      />
      <Accordion type="single" collapsible className="w-full">
        {questions.map(({ question, answer }, index) => (
          <AccordionItem key={question} value={`question-${index + 1}`} className="border-border/70">
            <AccordionTrigger className="py-5 text-left text-[15px] hover:no-underline">{question}</AccordionTrigger>
            <AccordionContent className="max-w-[650px] pb-5 text-sm leading-6 text-secondary">{answer}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
