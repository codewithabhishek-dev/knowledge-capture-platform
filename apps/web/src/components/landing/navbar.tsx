"use client";

import Link from "next/link";
import { BookOpenText, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const links = [
  { label: "How it works", href: "#how-it-works" },
  { label: "Features", href: "#features" },
  { label: "Use cases", href: "#use-cases" },
  { label: "FAQ", href: "#faq" },
];

export function Navbar() {
  return (
    <header className="landing-container landing-nav-container fixed left-1/2 top-3 z-40 -translate-x-1/2 rounded-2xl border border-border/80 bg-background/80 shadow-lg shadow-black/20 backdrop-blur-xl">
      <nav
        className="mx-auto flex h-14 w-full items-center justify-between gap-5 px-4 sm:px-5"
        aria-label="Main navigation"
      >
        <Link href="/" className="group inline-flex items-center gap-2.5 font-semibold tracking-tight text-foreground">
          <span className="grid size-9 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
            <BookOpenText size={18} aria-hidden="true" />
          </span>
          <span>Knowledge Capture</span>
        </Link>

        <div className="hidden items-center gap-7 md:flex">
          {links.map((link) => (
            <a key={link.href} href={link.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
              {link.label}
            </a>
          ))}
        </div>

        <div className="hidden items-center gap-2 md:flex">
          <Button variant="ghost" asChild>
            <Link href="/auth/login">Sign in</Link>
          </Button>
          <Button asChild className="h-10 rounded-lg px-4 shadow-sm shadow-primary/10">
            <Link href="/auth/register">Get started</Link>
          </Button>
        </div>

        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" className="md:hidden" aria-label="Open navigation">
              <Menu aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="border-border bg-popover px-5">
            <SheetHeader className="px-0 text-left">
              <SheetTitle className="flex items-center gap-2.5">
                <BookOpenText className="text-primary" size={19} aria-hidden="true" />
                Knowledge Capture
              </SheetTitle>
              <SheetDescription>Keep the ideas worth coming back to.</SheetDescription>
            </SheetHeader>
            <div className="grid gap-1">
              {links.map((link) => (
                <SheetClose asChild key={link.href}>
                  <Button variant="ghost" asChild className="h-11 justify-start px-3 text-muted-foreground">
                    <a href={link.href}>{link.label}</a>
                  </Button>
                </SheetClose>
              ))}
            </div>
            <div className="mt-auto grid gap-2 border-t border-border pt-5">
              <SheetClose asChild>
                <Button variant="outline" asChild className="h-11">
                  <Link href="/auth/login">Sign in</Link>
                </Button>
              </SheetClose>
              <SheetClose asChild>
                <Button asChild className="h-11">
                  <Link href="/auth/register">Get started</Link>
                </Button>
              </SheetClose>
            </div>
          </SheetContent>
        </Sheet>
      </nav>
    </header>
  );
}
