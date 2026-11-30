import type { Metadata } from "next";
import { FeaturesSection } from "@/components/landing/features-section";
import { FAQSection } from "@/components/landing/faq-section";
import { FinalCTA } from "@/components/landing/final-cta";
import { Footer } from "@/components/landing/footer";
import { HeroSection } from "@/components/landing/hero-section";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Navbar } from "@/components/landing/navbar";
import { ProductShowcase } from "@/components/landing/product-showcase";
import { UseCasesSection } from "@/components/landing/use-cases-section";

export const metadata: Metadata = {
  title: "Knowledge Capture — Keep what matters",
  description:
    "Keep useful passages with their sources and organize ideas in personal workspaces.",
  openGraph: {
    title: "Knowledge Capture — Keep what matters",
    description:
      "A personal space for the passages, sources, and ideas worth returning to.",
  },
};

export default function Home() {
  return (
    <main className="min-h-screen overflow-clip bg-background text-foreground">
      <Navbar />
      <HeroSection />
      <HowItWorks />
      <FeaturesSection />
      <UseCasesSection />
      <ProductShowcase />
      <FAQSection />
      <FinalCTA />
      <Footer />
    </main>
  );
}
