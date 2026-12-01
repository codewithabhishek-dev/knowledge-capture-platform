import type { Metadata } from "next";
import { Footer } from "@/components/landing/footer";
import { HeroSection } from "@/components/landing/hero-section";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Navbar } from "@/components/landing/navbar";
import { ProductAbout } from "@/components/landing/product-about";

export const metadata: Metadata = {
  title: "Knowledge Capture — Keep knowledge within reach",
  description:
    "Save useful passages from the web, keep their original sources close, and organize ideas in personal workspaces.",
  openGraph: {
    title: "Knowledge Capture — Keep knowledge within reach",
    description:
      "A personal space for the passages, sources, and ideas worth returning to.",
  },
};

export default function Home() {
  return (
    <main className="min-h-screen overflow-clip bg-background text-foreground">
      <Navbar />
      <HeroSection />
      <ProductAbout />
      <HowItWorks />
      <Footer />
    </main>
  );
}
