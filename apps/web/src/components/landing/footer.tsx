import Link from "next/link";
import { BookOpenText } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";

const footerLinks = [
  { label: "Home", href: "#home" },
  { label: "About", href: "#about" },
  { label: "How it works", href: "#how-it-works" },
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
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
          {footerLinks.map((link) => <a key={link.href} href={link.href} className="transition-colors hover:text-foreground">{link.label}</a>)}
          <Button variant="link" asChild className="h-auto px-0 py-1 text-xs text-muted-foreground hover:text-foreground">
            <Link href="/auth/login">Sign in</Link>
          </Button>
          <Button variant="link" asChild className="h-auto px-0 py-1 text-xs text-muted-foreground hover:text-foreground">
            <Link href="/auth/register">Get started</Link>
          </Button>
        </div>
      </div>
      <p className="mt-7 text-[11px] text-muted-foreground">© 2026 Knowledge Capture</p>
    </footer>
  );
}
