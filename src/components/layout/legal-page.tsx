import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Eyebrow, Container } from "./container";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";

export interface LegalPageProps {
  title: string;
  /** One-paragraph plain-language summary shown under the title. */
  intro: string;
  /** Human-readable date string, e.g. "29 November 2026". */
  updated: string;
  children: ReactNode;
}

/**
 * Shell for the public legal pages (`/privacy`, `/terms`).
 *
 * Wraps the standard site chrome (header + footer) so these pages feel like
 * part of Quiz Tomb, and renders the title block plus the numbered-free
 * section stack inside one card.
 */
export function LegalPage({ title, intro, updated, children }: LegalPageProps) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden">
      <SiteHeader />
      <main id="main" className="flex-1 min-w-0">
        <Container className="py-12 sm:py-16">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-mist-400 transition-colors hover:text-lime-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to home
          </Link>

          <div className="mt-6 max-w-3xl">
            <Eyebrow>Legal</Eyebrow>
            <h1 className="font-display mt-3 text-4xl leading-tight font-semibold sm:text-5xl">
              {title}
            </h1>
            <p className="mt-4 text-base leading-relaxed text-mist-400">{intro}</p>
            <p className="mono-code mt-3 text-xs text-mist-400/80">
              LAST UPDATED {updated.toUpperCase()}
            </p>
          </div>

          <div className="surface mt-8 max-w-3xl space-y-10 rounded-card p-6 sm:p-10">{children}</div>
        </Container>
      </main>
      <SiteFooter />
    </div>
  );
}

export interface LegalSectionProps {
  title: string;
  children: ReactNode;
}

/** One titled block of legal copy: an `h2` plus flowed paragraphs and lists. */
export function LegalSection({ title, children }: LegalSectionProps) {
  return (
    <section>
      <h2 className="font-display text-xl font-semibold sm:text-2xl">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-mist-400 sm:text-[0.95rem]">
        {children}
      </div>
    </section>
  );
}

/** Muted bullet list used throughout the legal copy. */
export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item, index) => (
        <li key={index} className="flex gap-2.5">
          <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lime-400/70" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Mailto link styled to match the rest of the legal copy. */
export function LegalContactLink({ children }: { children: ReactNode }) {
  return (
    <a href="mailto:nidhishmaurya2@gmail.com" className="text-lime-400 hover:underline">
      {children}
    </a>
  );
}