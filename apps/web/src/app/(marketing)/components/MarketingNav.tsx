"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const navigation = [
  { label: "Preview", href: "#product-demo" },
  { label: "How it works", href: "#how-it-works" },
  { label: "What you keep", href: "#features" },
];

export default function MarketingNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const closeMenu = () => setOpen(false);

  return (
    <header className={`site-header ${scrolled ? "site-header-scrolled" : ""}`}>
      <nav className="nav-inner" aria-label="Main navigation">
        <Link href="/" className="brand-lockup" aria-label="Knowledge Capture home" onClick={closeMenu}>
          <span className="brand-mark" aria-hidden="true">K</span>
          <span>Knowledge Capture</span>
        </Link>

        <div className="desktop-nav-links">
          {navigation.map((item) => (
            <a key={item.href} href={item.href} className="nav-link">
              {item.label}
            </a>
          ))}
        </div>

        <div className="desktop-nav-actions">
          <Link href="/auth/login" className="sign-in-link">
            Sign in
          </Link>
          <Link href="/auth/register" className="nav-cta">
            Get started
          </Link>
        </div>

        <button
          type="button"
          className="mobile-menu-toggle"
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
          aria-controls="mobile-navigation"
          onClick={() => setOpen((value) => !value)}
        >
          <span aria-hidden="true">{open ? "×" : "☰"}</span>
        </button>
      </nav>

      {open && (
        <div id="mobile-navigation" className="mobile-navigation">
          {navigation.map((item) => (
            <a key={item.href} href={item.href} onClick={closeMenu}>
              {item.label}
            </a>
          ))}
          <div className="mobile-navigation-actions">
            <Link href="/auth/login" onClick={closeMenu}>Sign in</Link>
            <Link href="/auth/register" onClick={closeMenu}>Get started</Link>
          </div>
        </div>
      )}
    </header>
  );
}
