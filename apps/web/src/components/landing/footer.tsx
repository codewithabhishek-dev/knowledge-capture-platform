import Link from "next/link";
import { BookOpenText } from "lucide-react";
import { Separator } from "@/components/ui/separator";

const footerLinks = [
  { label: "How it works", href: "#how-it-works" },
  { label: "Features", href: "#features" },
  { label: "Use cases", href: "#use-cases" },
  { label: "FAQ", href: "#faq" },
];

export function Footer() {
  return (
    <footer className="landing-container pb-7">
      <Separator className="mb-7 bg-border/70" />
      <div className="flex items-start justify-between gap-10 max-[700px]:flex-col max-[700px]:gap-6">
        <div className="max-w-[340px]">
          <Link href="/" className="inline-flex items-center gap-2.5 text-sm font-semibold tracking-tight text-foreground">
            <span className="grid size-8 place-items-center rounded-lg border border-primary/20 bg-primary/10 text-primary"><BookOpenText size={16} aria-hidden="true" /></span>
            Knowledge Capture
          </Link>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">A personal place for the passages, sources, and ideas worth returning to.</p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-3 text-xs text-muted-foreground">
          {footerLinks.map((link) => <a key={link.href} href={link.href} className="transition-colors hover:text-foreground">{link.label}</a>)}
          <Link href="/auth/login" className="transition-colors hover:text-foreground">Sign in</Link>
          <Link href="/auth/register" className="transition-colors hover:text-foreground">Get started</Link>
        </div>
      </div>
      <p className="mt-7 text-[11px] text-muted-foreground">© 2026 Knowledge Capture</p>
    </footer>
  );
}
