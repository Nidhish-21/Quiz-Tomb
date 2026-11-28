import Link from "next/link";
import { ScanLine } from "lucide-react";
import { SITE_NAME } from "@/lib/constants";
import { Container } from "./container";
import { SportifyMark } from "./sportify-mark";
import { HostNavButton } from "./host-nav-button";
import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "Home" },
  { href: "/quizzes", label: "Quizzes" },
  { href: "/play", label: "Play" },
];

export function SiteHeader({ className }: { className?: string }) {
  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-mist-100/10 bg-arena-950/80 backdrop-blur-xl",
        className,
      )}
    >
      <Container className="flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3">
          <SportifyMark />
          <span className="font-display text-lg leading-none font-semibold tracking-tight">
            {SITE_NAME}
          </span>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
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
            className="ml-1 inline-flex items-center gap-2 rounded-full bg-lime-400 px-4 py-2 text-sm font-semibold text-arena-950 transition-transform hover:scale-[1.02]"
          >
            <ScanLine className="h-4 w-4" />
            Join a room
          </Link>
          <HostNavButton />
        </nav>
      </Container>
    </header>
  );
}