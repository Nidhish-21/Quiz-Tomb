"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, ScanLine, X } from "lucide-react";
import { SITE_NAME } from "@/lib/constants";
import { Container } from "./container";
import { QuizTombMark } from "./quiz-tomb-mark";
import { HostNavButton } from "./host-nav-button";
import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "Home" },
  { href: "/quizzes", label: "Quizzes" },
  { href: "/play", label: "Play" },
];

/**
 * Site header.
 *
 * Below `md` the secondary links and the host button collapse into a compact
 * disclosure sheet, so a 375 px viewport never scrolls sideways (M-5). The
 * primary "Join a room" action stays one tap away as an icon button.
 */
export function SiteHeader({ className }: { className?: string }) {
  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-mist-100/10 bg-arena-950/80 backdrop-blur-xl",
        className,
      )}
    >
      <Container className="flex h-16 items-center justify-between gap-3">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          <QuizTombMark />
          <span className="truncate font-display text-lg leading-none font-semibold tracking-tight">
            {SITE_NAME}
          </span>
        </Link>

        {/* Desktop: full nav */}
        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex lg:gap-2">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-full px-3 py-2 text-sm text-mist-400 transition-colors hover:bg-arena-800/60 hover:text-mist-100"
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/play"
            className="ml-1 inline-flex items-center gap-2 rounded-full bg-gradient-flux px-4 py-2 text-sm font-semibold text-white shadow-glow-flux transition-transform hover:scale-[1.02]"
          >
            <ScanLine className="h-4 w-4" />
            Join a room
          </Link>
          <HostNavButton />
        </nav>

        {/* Mobile: compact join button + disclosure menu */}
        <div className="flex items-center gap-2 md:hidden">
          <Link
            href="/play"
            aria-label="Join a room"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-gradient-flux text-white shadow-glow-flux transition-transform active:scale-95"
          >
            <ScanLine className="h-5 w-5" />
          </Link>
          <MobileMenu />
        </div>
      </Container>
    </header>
  );
}

function MobileMenu() {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-mist-100/20 text-mist-100 transition-colors hover:border-flux-400/60 hover:text-flux-400"
      >
        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>

      {open ? (
        <div
          role="menu"
          className="surface-raised absolute right-0 top-12 z-50 w-56 rounded-2xl p-2"
          onClick={() => setOpen(false)}
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              role="menuitem"
              className="block rounded-xl px-3 py-2.5 text-sm text-mist-100 transition-colors hover:bg-arena-800/60 hover:text-flux-400"
            >
              {link.label}
            </Link>
          ))}
          <div className="mt-1 border-t border-mist-100/10 pt-1">
            <HostNavButton className="w-full justify-center" />
          </div>
        </div>
      ) : null}
    </div>
  );
}