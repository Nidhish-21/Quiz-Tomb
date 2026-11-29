import * as React from "react";
import { cn } from "@/lib/utils";

export function Container({
  className,
  size = "default",
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { size?: "default" | "wide" | "narrow" }) {
  return (
    <div
      className={cn(
        // `min-w-0` + `overflow-x-hidden` keep long content (room codes, quiz
        // titles, nav rows) from forcing a horizontal page scroll at 375 px.
        "mx-auto w-full min-w-0 max-w-full overflow-x-hidden px-4 sm:px-6 lg:px-8",
        size === "narrow" && "max-w-3xl",
        size === "default" && "max-w-6xl",
        size === "wide" && "max-w-7xl",
        className,
      )}
      {...props}
    />
  );
}

export function Section({
  className,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return <section className={cn("relative py-14 sm:py-20", className)} {...props} />;
}

export function Eyebrow({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn(
        "text-[0.7rem] font-semibold tracking-[0.24em] text-lime-400/90 uppercase",
        className,
      )}
      {...props}
    />
  );
}

export function SectionHeading({
  title,
  description,
  className,
  action,
}: {
  title: string;
  description?: string;
  className?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className={cn("mb-8 flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="max-w-2xl">
        <h2 className="font-display text-3xl sm:text-4xl">{title}</h2>
        {description ? (
          <p className="mt-3 text-sm leading-relaxed text-mist-400">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}