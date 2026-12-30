"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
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
import { BrandMark, BrandName } from "@/components/shared/brand";

const links = [
  { label: "Home", href: "#home" },
  { label: "About", href: "#about" },
  { label: "How it works", href: "#how-it-works" },
];

export function Navbar() {
  return (
    <header className="fixed left-1/2 top-4 z-40 w-[min(calc(100%-2rem),1160px)] -translate-x-1/2 rounded-md border border-border/70 bg-background/85 shadow-xl shadow-black/25 backdrop-blur-xl">
      <nav
        className="flex h-[64px] w-full items-center justify-between gap-4 px-3 sm:h-[68px] sm:gap-5 sm:px-5"
        aria-label="Main navigation"
      >
        <Link href="/" className="inline-flex shrink-0 items-center gap-2 text-xl font-bold tracking-tight text-foreground">
          <BrandMark />
          <BrandName />
        </Link>

        <div className="hidden items-center gap-8 lg:flex">
          {links.map((link) => (
            <a key={link.href} href={link.href} className="text-[15px] text-muted-foreground transition-colors hover:text-foreground xl:text-base">
              {link.label}
            </a>
          ))}
        </div>

        <div className="hidden items-center gap-2 md:flex">
          <Button variant="ghost" asChild className="h-10 px-3 text-sm text-muted-foreground hover:text-foreground">
            <Link href="/auth/login">Sign in</Link>
          </Button>
          <Button asChild className="h-10 rounded-md px-4 text-sm shadow-sm shadow-primary/10">
            <Link href="/auth/register">Get started</Link>
          </Button>
        </div>

        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" className="size-9 border-border/70 bg-white/[0.025] md:hidden" aria-label="Open navigation">
              <Menu aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="border-border bg-popover px-5">
            <SheetHeader className="px-0 text-left">
              <SheetTitle className="flex items-center gap-2">
                <BrandMark />
                <BrandName />
              </SheetTitle>
              <SheetDescription>Keep the ideas worth coming back to.</SheetDescription>
            </SheetHeader>
            <div className="grid gap-1">
              {links.map((link) => (
                <SheetClose asChild key={link.href}>
                  <Button variant="ghost" asChild className="h-12 justify-start px-3 text-base text-muted-foreground">
                    <a href={link.href}>{link.label}</a>
                  </Button>
                </SheetClose>
              ))}
            </div>
            <div className="mt-auto grid gap-2 border-t border-border pt-5">
              <SheetClose asChild>
                <Button variant="outline" asChild className="h-12 text-base">
                  <Link href="/auth/login">Sign in</Link>
                </Button>
              </SheetClose>
              <SheetClose asChild>
                <Button asChild className="h-12 text-base">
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
